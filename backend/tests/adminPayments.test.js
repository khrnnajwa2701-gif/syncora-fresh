import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { setMockStatus } from '../src/integrations/npay.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@adminpay-test.invalid';
const EVENT_PREFIX = 'adminpay-test:';
let server;
let baseUrl;
let owner;
let buyer;
let reader;
let operator;
let outsider;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.npay.mode, 'mock', 'Tes pembayaran hanya boleh memakai mode mock');

async function cleanup() {
  const orderWhere = { user: { email: { endsWith: DOMAIN } } };
  const payments = await prisma.payment.findMany({ where: { order: orderWhere }, select: { id: true } });
  const ids = payments.map((payment) => payment.id);
  await prisma.paymentWebhook.deleteMany({
    where: { OR: [{ paymentId: { in: ids } }, { eventKey: { startsWith: EVENT_PREFIX } }] },
  });
  await prisma.activityLog.deleteMany({
    where: { OR: [{ entityId: { in: ids } }, { actor: { email: { endsWith: DOMAIN } } }] },
  });
  await prisma.payment.deleteMany({ where: { id: { in: ids } } });
  await prisma.order.deleteMany({ where: orderWhere });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-tes-123'),
      roleId: role.id,
      userPermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

async function request(method, path, user) {
  const response = await fetch(`${baseUrl}${path}`, { method, headers: user ? { Cookie: user.cookie } : {} });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) : null };
}

async function createPayment(status = 'UNPAID') {
  const order = await prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '15000',
      totalAmount: '15000',
      paymentMethod: 'QRIS',
    },
  });
  const payment = await prisma.payment.create({
    data: {
      orderId: order.id,
      method: 'QRIS',
      gateway: 'NPAY',
      gatewayReference: `mock-${randomUUID()}`,
      chargedAmount: '15000',
      feeAmount: '0',
      amount: '15000',
      qrImage: 'data:image/svg+xml,rahasia-qr',
      status,
      idempotencyKey: randomUUID(),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });
  return { order, payment };
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('apay_owner', 'OWNER');
  buyer = await createUser('apay_buyer', 'BUYER');
  reader = await createUser('apay_reader', 'ADMIN', ['transaction.read']);
  operator = await createUser('apay_operator', 'ADMIN', ['transaction.read', 'order.update']);
  outsider = await createUser('apay_outsider', 'ADMIN', ['product.read']);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('halaman pembayaran hanya untuk staf yang berizin', async () => {
  for (const path of ['/api/admin/payments', '/api/admin/payments/webhooks']) {
    assert.equal((await request('GET', path, null)).status, 401);
    assert.equal((await request('GET', path, buyer)).status, 403);
    assert.equal((await request('GET', path, outsider)).status, 403);
    assert.equal((await request('GET', path, reader)).status, 200);
    assert.equal((await request('GET', path, owner)).status, 200);
  }
});

test('daftar pembayaran menampilkan nomor pesanan tanpa data sensitif', async () => {
  const { order, payment } = await createPayment('UNPAID');
  const paid = await createPayment('PAID');

  const result = await request('GET', '/api/admin/payments?limit=50', reader);
  assert.equal(result.status, 200);
  const row = result.body.payments.find((item) => item.id === payment.id);
  assert.equal(row.reference, order.orderNumber);
  assert.equal(row.kind, 'ORDER');
  assert.equal(result.text.includes('qrImage'), false);
  assert.equal(result.text.includes('rahasia-qr'), false);
  assert.equal(result.text.includes('idempotencyKey'), false);

  const onlyPaid = await request('GET', '/api/admin/payments?status=PAID&limit=50', reader);
  assert.ok(onlyPaid.body.payments.some((item) => item.id === paid.payment.id));
  assert.equal(onlyPaid.body.payments.some((item) => item.id === payment.id), false);

  assert.equal((await request('GET', '/api/admin/payments?status=ASAL', reader)).status, 400);
});

test('daftar webhook hanya menampilkan kolom payload yang dikenal', async () => {
  const { payment } = await createPayment('UNPAID');
  await prisma.paymentWebhook.create({
    data: {
      paymentId: payment.id,
      gateway: 'NPAY',
      eventKey: `${EVENT_PREFIX}gagal`,
      signatureValid: true,
      status: 'FAILED',
      errorMessage: 'Nominal pembayaran tidak cocok',
      payload: { event: 'transaction.paid', id: payment.gatewayReference, amount: 14000, rahasia: 'jangan-tampil' },
    },
  });
  await prisma.paymentWebhook.create({
    data: {
      gateway: 'NPAY',
      eventKey: `${EVENT_PREFIX}ditolak`,
      signatureValid: false,
      status: 'REJECTED',
      errorMessage: 'Signature tidak valid',
      payload: {},
    },
  });

  const failed = await request('GET', '/api/admin/payments/webhooks?status=FAILED&limit=50', reader);
  assert.equal(failed.status, 200);
  const row = failed.body.webhooks.find((item) => item.eventKey === `${EVENT_PREFIX}gagal`);
  assert.equal(row.errorMessage, 'Nominal pembayaran tidak cocok');
  assert.equal(row.payload.amount, 14000);
  assert.equal(failed.text.includes('jangan-tampil'), false);
  assert.equal(failed.body.webhooks.some((item) => item.eventKey === `${EVENT_PREFIX}ditolak`), false);

  const rejected = await request('GET', '/api/admin/payments/webhooks?status=REJECTED&limit=50', reader);
  const bad = rejected.body.webhooks.find((item) => item.eventKey === `${EVENT_PREFIX}ditolak`);
  assert.equal(bad.signatureValid, false);
  assert.equal(bad.paymentId, null);
});

test('cek ulang menerapkan status dari gateway dan tercatat', async () => {
  const { order, payment } = await createPayment('UNPAID');

  assert.equal((await request('POST', `/api/admin/payments/${payment.id}/recheck`, reader)).status, 403);
  assert.equal((await request('POST', `/api/admin/payments/${payment.id}/recheck`, buyer)).status, 403);

  const pending = await request('POST', `/api/admin/payments/${payment.id}/recheck`, operator);
  assert.equal(pending.status, 200);
  assert.equal(pending.body.payment.status, 'UNPAID');

  setMockStatus(payment.gatewayReference, 'paid', 15000);
  const paid = await request('POST', `/api/admin/payments/${payment.id}/recheck`, operator);
  assert.equal(paid.status, 200);
  assert.equal(paid.body.payment.status, 'PAID');
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).paymentStatus, 'PAID');

  assert.equal((await request('POST', `/api/admin/payments/${payment.id}/recheck`, operator)).status, 409);
  assert.equal((await request('POST', `/api/admin/payments/${randomUUID()}/recheck`, operator)).status, 404);
  assert.equal((await request('POST', '/api/admin/payments/bukan-uuid/recheck', operator)).status, 400);
  assert.ok(await prisma.activityLog.findFirst({ where: { action: 'payment.recheck', entityId: payment.id } }));
});

test('cek ulang dengan nominal tidak cocok ditolak tanpa mengubah pembayaran', async () => {
  const { payment } = await createPayment('UNPAID');
  setMockStatus(payment.gatewayReference, 'paid', 14000);

  const result = await request('POST', `/api/admin/payments/${payment.id}/recheck`, operator);
  assert.equal(result.status, 409);
  assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status, 'UNPAID');
});
