import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { applyWalletEntry } from '../src/services/ledger.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@wallet-test.invalid';
let server;
let baseUrl;
let owner;
let reader;
let counter = 0;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.npay.mode, 'mock', 'Tes saldo hanya boleh memakai mode mock');

async function cleanup() {
  const userWhere = { email: { endsWith: DOMAIN } };
  const users = await prisma.user.findMany({ where: userWhere, select: { id: true } });
  const userIds = users.map((user) => user.id);
  const orderWhere = { userId: { in: userIds } };
  const payments = await prisma.payment.findMany({
    where: { OR: [{ order: orderWhere }, { deposit: { userId: { in: userIds } } }] },
    select: { id: true },
  });
  const paymentIds = payments.map((payment) => payment.id);

  await prisma.paymentWebhook.deleteMany({ where: { paymentId: { in: paymentIds } } });
  await prisma.activityLog.deleteMany({ where: { OR: [{ actorId: { in: userIds } }, { entityId: { in: paymentIds } }] } });
  await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: { in: userIds } } } });
  await prisma.refund.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
  await prisma.deposit.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.order.deleteMany({ where: orderWhere });
  await prisma.wallet.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: userWhere });
}

async function createUser(roleName, permissionKeys = []) {
  counter += 1;
  const name = `wal_${roleName.toLowerCase()}_${counter}`;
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

function fund(user, amount) {
  return prisma.$transaction((tx) =>
    applyWalletEntry(tx, {
      userId: user.id,
      type: 'CREDIT',
      source: 'ADJUSTMENT',
      amount,
      idempotencyKey: `test-fund:${randomUUID()}`,
    }),
  );
}

function createOrder(user, overrides = {}) {
  return prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: user.id,
      subtotal: '15000',
      totalAmount: '15000',
      paymentMethod: 'WALLET',
      ...overrides,
    },
  });
}

async function request(method, path, { user, body, key } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Cookie: user.cookie } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, body: JSON.parse(text) };
}

function sendWebhook(payload) {
  const raw = JSON.stringify(payload);
  const signature = createHmac('sha256', settings.npay.webhookSecret).update(raw).digest('hex');
  return fetch(`${baseUrl}/api/webhooks/npay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-NPay-Signature': signature },
    body: raw,
  });
}

const balanceOf = async (user) => (await prisma.wallet.findUnique({ where: { userId: user.id } }))?.balance.toString() ?? '0';
const paidEvent = (payment, amount) => ({ event: 'transaction.paid', id: payment.gatewayReference, amount, status: 'paid' });

async function createDeposit(user, amount = 50000) {
  const result = await request('POST', '/api/wallet/deposits', { user, body: { amount }, key: randomUUID() });
  assert.equal(result.status, 201);
  const payment = await prisma.payment.findFirstOrThrow({ where: { depositId: result.body.deposit.id } });
  return { deposit: result.body.deposit, payment };
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('OWNER');
  reader = await createUser('ADMIN', ['order.read']);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('deposit hanya menambah saldo setelah webhook, dan hanya sekali', async () => {
  const buyer = await createUser('BUYER');
  const { deposit, payment } = await createDeposit(buyer);
  assert.equal(deposit.status, 'PENDING');
  assert.equal(await balanceOf(buyer), '0');

  const event = paidEvent(payment, 50000);
  const responses = await Promise.all(Array.from({ length: 5 }, () => sendWebhook(event)));
  assert.ok(responses.every((response) => response.status === 200));
  await sendWebhook(event);

  assert.equal(await balanceOf(buyer), '50000');
  assert.equal(await prisma.walletTransaction.count({ where: { depositId: deposit.id } }), 1);
});

test('permintaan deposit yang diulang tidak membuat deposit ganda', async () => {
  const buyer = await createUser('BUYER');
  const key = randomUUID();
  const first = await request('POST', '/api/wallet/deposits', { user: buyer, body: { amount: 20000 }, key });
  const second = await request('POST', '/api/wallet/deposits', { user: buyer, body: { amount: 20000 }, key });
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(second.body.deposit.id, first.body.deposit.id);
});

test('nominal webhook yang salah tidak menambah saldo', async () => {
  const buyer = await createUser('BUYER');
  const { payment } = await createDeposit(buyer);
  assert.equal((await sendWebhook(paidEvent(payment, 999999))).status, 200);
  assert.equal(await balanceOf(buyer), '0');
});

test('deposit di luar batas dan tanpa kunci ditolak', async () => {
  const buyer = await createUser('BUYER');
  for (const amount of [9999, 5000001, 15000.5]) {
    const result = await request('POST', '/api/wallet/deposits', { user: buyer, body: { amount }, key: randomUUID() });
    assert.equal(result.status, 400);
  }
  assert.equal((await request('POST', '/api/wallet/deposits', { user: buyer, body: { amount: 20000 } })).status, 400);
});

test('deposit yang dibayar setelah QR kedaluwarsa tetap masuk satu kali', async () => {
  const buyer = await createUser('BUYER');
  const { deposit, payment } = await createDeposit(buyer);
  await prisma.payment.update({ where: { id: payment.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const checked = await request('GET', `/api/wallet/deposits/${deposit.id}`, { user: buyer });
  assert.equal(checked.body.deposit.status, 'EXPIRED');

  await sendWebhook(paidEvent(payment, 50000));
  await sendWebhook(paidEvent(payment, 50000));
  assert.equal(await balanceOf(buyer), '50000');
  const final = await prisma.deposit.findUniqueOrThrow({ where: { id: deposit.id } });
  assert.equal(final.status, 'PAID');
});

test('bayar dengan saldo memotong saldo dan mencatat buku besar', async () => {
  const buyer = await createUser('BUYER');
  await fund(buyer, 20000);
  const order = await createOrder(buyer);
  const result = await request('POST', `/api/orders/${order.id}/payments/wallet`, { user: buyer });
  assert.equal(result.status, 200);
  assert.equal(await balanceOf(buyer), '5000');

  const entry = await prisma.walletTransaction.findFirstOrThrow({ where: { orderId: order.id } });
  assert.equal(entry.type, 'DEBIT');
  assert.equal(entry.balanceBefore.toString(), '20000');
  assert.equal(entry.balanceAfter.toString(), '5000');
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.paymentStatus, 'PAID');
});

test('saldo kurang ditolak dan pesanan tetap belum dibayar', async () => {
  const buyer = await createUser('BUYER');
  await fund(buyer, 14999);
  const order = await createOrder(buyer);
  const result = await request('POST', `/api/orders/${order.id}/payments/wallet`, { user: buyer });
  assert.equal(result.status, 409);
  assert.equal(await balanceOf(buyer), '14999');
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.paymentStatus, 'UNPAID');
  assert.equal(await prisma.payment.count({ where: { orderId: order.id } }), 0);
});

test('satu pesanan dibayar bersamaan hanya memotong sekali', async () => {
  const buyer = await createUser('BUYER');
  await fund(buyer, 100000);
  const order = await createOrder(buyer);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => request('POST', `/api/orders/${order.id}/payments/wallet`, { user: buyer })),
  );
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(await balanceOf(buyer), '85000');
  assert.equal(await prisma.walletTransaction.count({ where: { orderId: order.id } }), 1);
});

test('dua pesanan bersamaan tidak bisa memakai saldo yang sama', async () => {
  const buyer = await createUser('BUYER');
  await fund(buyer, 20000);
  const orders = await Promise.all([createOrder(buyer), createOrder(buyer), createOrder(buyer)]);
  const results = await Promise.all(
    orders.map((order) => request('POST', `/api/orders/${order.id}/payments/wallet`, { user: buyer })),
  );
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(await balanceOf(buyer), '5000');
  assert.equal(await prisma.order.count({ where: { userId: buyer.id, paymentStatus: 'PAID' } }), 1);
});

test('pesanan orang lain dan metode yang salah ditolak', async () => {
  const buyer = await createUser('BUYER');
  const other = await createUser('BUYER');
  await fund(other, 100000);
  const order = await createOrder(buyer);
  assert.equal((await request('POST', `/api/orders/${order.id}/payments/wallet`, { user: other })).status, 404);
  assert.equal(await balanceOf(other), '100000');

  const qris = await createOrder(other, { paymentMethod: 'QRIS' });
  assert.equal((await request('POST', `/api/orders/${qris.id}/payments/wallet`, { user: other })).status, 409);
});

test('saldo hanya untuk pembeli, dan pembeli melihat catatannya sendiri', async () => {
  assert.equal((await request('GET', '/api/wallet')).status, 401);
  assert.equal((await request('GET', '/api/wallet', { user: owner })).status, 403);

  const buyer = await createUser('BUYER');
  const other = await createUser('BUYER');
  await fund(other, 5000);
  const mine = await request('GET', '/api/wallet', { user: buyer });
  assert.equal(mine.body.balance, '0');
  assert.equal(mine.body.transactions.length, 0);
});

test('refund menambah saldo sekali, walau diminta bersamaan', async () => {
  const buyer = await createUser('BUYER');
  const order = await createOrder(buyer, { paymentMethod: 'QRIS', paymentStatus: 'PAID', orderStatus: 'PAID' });
  const path = `/api/admin/orders/${order.id}/refund`;
  const body = { reason: 'Produk gagal dikirim' };
  const results = await Promise.all(Array.from({ length: 5 }, () => request('POST', path, { user: owner, body })));

  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(await balanceOf(buyer), '15000');
  assert.equal(await prisma.refund.count({ where: { orderId: order.id } }), 1);
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.orderStatus, 'REFUNDED');
  assert.equal(updated.paymentStatus, 'REFUNDED');
});

test('refund mengikuti izin dan status pesanan', async () => {
  const buyer = await createUser('BUYER');
  const body = { reason: 'Alasan tes' };
  const paid = await createOrder(buyer, { paymentStatus: 'PAID', orderStatus: 'PAID' });

  assert.equal((await request('POST', `/api/admin/orders/${paid.id}/refund`, { user: buyer, body })).status, 403);
  assert.equal((await request('POST', `/api/admin/orders/${paid.id}/refund`, { user: reader, body })).status, 403);

  const unpaid = await createOrder(buyer);
  const delivered = await createOrder(buyer, { paymentStatus: 'PAID', orderStatus: 'SUCCESS' });
  assert.equal((await request('POST', `/api/admin/orders/${unpaid.id}/refund`, { user: owner, body })).status, 409);
  assert.equal((await request('POST', `/api/admin/orders/${delivered.id}/refund`, { user: owner, body })).status, 409);
  assert.equal(await balanceOf(buyer), '0');
});

test('pembayaran yang masuk setelah batal bisa di-refund ke saldo', async () => {
  const buyer = await createUser('BUYER');
  const order = await createOrder(buyer, { paymentMethod: 'QRIS', paymentStatus: 'PAID', orderStatus: 'CANCELLED' });
  const result = await request('POST', `/api/admin/orders/${order.id}/refund`, {
    user: owner,
    body: { reason: 'Dibayar setelah dibatalkan' },
  });
  assert.equal(result.status, 201);
  assert.equal(await balanceOf(buyer), '15000');
});

test('rekonsiliasi menemukan saldo yang tidak cocok', async () => {
  const buyer = await createUser('BUYER');
  await fund(buyer, 10000);
  const path = '/api/admin/wallets/reconciliation';
  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: buyer.id } });
  const before = await request('GET', path, { user: owner });
  assert.equal(before.body.mismatches.some((item) => item.id === wallet.id), false);

  await prisma.wallet.update({ where: { id: wallet.id }, data: { balance: '999999' } });
  const after = await request('GET', path, { user: owner });
  assert.equal(after.body.mismatches.some((item) => item.id === wallet.id), true);
  await prisma.wallet.update({ where: { id: wallet.id }, data: { balance: '10000' } });

  assert.equal((await request('GET', path, { user: reader })).status, 403);
});