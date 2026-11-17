import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { setMockStatus } from '../src/integrations/npay.js';
import { reconcilePendingPayments } from '../src/services/payment.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@payment-test.invalid';
let server;
let baseUrl;
let buyer;
let otherBuyer;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.npay.mode, 'mock', 'Tes pembayaran hanya boleh memakai mode mock');

async function cleanup() {
  const orderWhere = { user: { email: { endsWith: DOMAIN } } };
  const payments = await prisma.payment.findMany({ where: { order: orderWhere }, select: { id: true } });
  const ids = payments.map((payment) => payment.id);
  await prisma.paymentWebhook.deleteMany({
    where: { OR: [{ paymentId: { in: ids } }, { gateway: 'NPAY', signatureValid: false }, { eventKey: { startsWith: 'transaction.paid:tidak-dikenal' } }] },
  });
  await prisma.activityLog.deleteMany({ where: { entityId: { in: ids } } });
  await prisma.payment.deleteMany({ where: { id: { in: ids } } });
  await prisma.order.deleteMany({ where: orderWhere });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createBuyer(name) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'BUYER' } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-tes-123'),
      roleId: role.id,
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

function createOrder(overrides = {}) {
  return prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '15000',
      totalAmount: '15000',
      paymentMethod: 'QRIS',
      ...overrides,
    },
  });
}

async function request(method, path, cookie = buyer.cookie) {
  const response = await fetch(`${baseUrl}${path}`, { method, headers: { Cookie: cookie } });
  const text = await response.text();
  return { status: response.status, text, body: JSON.parse(text) };
}

function sendWebhook(payload, signature) {
  const raw = JSON.stringify(payload);
  const signed = signature ?? createHmac('sha256', settings.npay.webhookSecret).update(raw).digest('hex');
  return fetch(`${baseUrl}/api/webhooks/npay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-NPay-Signature': signed },
    body: raw,
  });
}

async function startPayment(order) {
  const result = await request('POST', `/api/orders/${order.id}/payments/qris`);
  assert.equal(result.status, 200);
  return prisma.payment.findUniqueOrThrow({ where: { id: result.body.payment.id } });
}

const paidEvent = (payment, amount = 15000) => ({
  event: 'transaction.paid',
  id: payment.gatewayReference,
  amount,
  status: 'paid',
  paid_at: new Date().toISOString(),
});

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  buyer = await createBuyer('pay_buyer');
  otherBuyer = await createBuyer('pay_buyer_lain');
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('QRIS dibuat sekali dan dipakai ulang selama masih berlaku', async () => {
  const order = await createOrder();
  const first = await request('POST', `/api/orders/${order.id}/payments/qris`);
  const second = await request('POST', `/api/orders/${order.id}/payments/qris`);

  assert.equal(first.status, 200);
  assert.equal(first.body.payment.status, 'UNPAID');
  assert.ok(first.body.payment.qrImage.startsWith('data:image/'));
  assert.equal(second.body.payment.id, first.body.payment.id);
  assert.equal(first.text.includes('gatewayReference'), false);
});

test('permintaan QRIS bersamaan hanya membuat satu yang aktif', async () => {
  const order = await createOrder();
  await Promise.all(Array.from({ length: 5 }, () => request('POST', `/api/orders/${order.id}/payments/qris`)));
  assert.equal(await prisma.payment.count({ where: { orderId: order.id, status: 'UNPAID' } }), 1);
});

test('webhook sah menandai pesanan lunas', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  const response = await sendWebhook(paidEvent(payment));
  assert.equal(response.status, 200);

  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.paymentStatus, 'PAID');
  assert.equal(updated.orderStatus, 'PAID');
});

test('webhook ganda hanya diproses sekali', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  const event = paidEvent(payment);
  const responses = await Promise.all(Array.from({ length: 5 }, () => sendWebhook(event)));
  assert.ok(responses.every((response) => response.status === 200));
  await sendWebhook(event);

  assert.equal(await prisma.activityLog.count({ where: { action: 'payment.paid', entityId: payment.id } }), 1);
  assert.equal(await prisma.paymentWebhook.count({ where: { paymentId: payment.id } }), 1);
  const updated = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  assert.equal(updated.status, 'PAID');
});

test('webhook palsu ditolak', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  const event = paidEvent(payment);
  const wrongKey = createHmac('sha256', 'kunci-salah').update(JSON.stringify(event)).digest('hex');

  for (const signature of [wrongKey, 'abc', '0'.repeat(64)]) {
    assert.equal((await sendWebhook(event, signature)).status, 401);
  }
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.paymentStatus, 'UNPAID');
});

test('webhook palsu yang berulang dicatat dengan batas per menit', async () => {
  await prisma.paymentWebhook.deleteMany({ where: { gateway: 'NPAY', signatureValid: false } });
  const event = { event: 'transaction.paid', id: 'banjir', amount: 1 };
  for (let i = 0; i < 35; i += 1) {
    assert.equal((await sendWebhook(event, '0'.repeat(64))).status, 401);
  }
  const logged = await prisma.paymentWebhook.count({ where: { gateway: 'NPAY', signatureValid: false } });
  assert.equal(logged, 30);
});

test('nominal yang tidak cocok tidak membuat pesanan lunas', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  const response = await sendWebhook(paidEvent(payment, 1));
  assert.equal(response.status, 200);

  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  const webhook = await prisma.paymentWebhook.findFirstOrThrow({ where: { paymentId: payment.id } });
  assert.equal(updated.paymentStatus, 'UNPAID');
  assert.equal(webhook.status, 'FAILED');
});

test('cek status dari server menandai pesanan lunas', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  setMockStatus(payment.gatewayReference, 'paid', 15000);

  const result = await request('GET', `/api/orders/${order.id}/payment`);
  assert.equal(result.status, 200);
  assert.equal(result.body.payment.status, 'PAID');
  assert.equal(result.body.order.orderStatus, 'PAID');
  assert.equal(result.body.payment.qrImage, null);
});

test('rekonsiliasi menangkap webhook yang terlewat', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  setMockStatus(payment.gatewayReference, 'paid', 15000);
  await reconcilePendingPayments();

  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.paymentStatus, 'PAID');
});

test('pembeli lain tidak bisa memakai pesanan orang lain', async () => {
  const order = await createOrder();
  assert.equal((await request('POST', `/api/orders/${order.id}/payments/qris`, otherBuyer.cookie)).status, 404);
  assert.equal((await request('GET', `/api/orders/${order.id}/payment`, otherBuyer.cookie)).status, 404);
  assert.equal(await prisma.payment.count({ where: { orderId: order.id } }), 0);
});

test('pembayaran setelah pesanan dibatalkan ditandai untuk ditinjau', async () => {
  const order = await createOrder();
  const payment = await startPayment(order);
  assert.equal((await request('POST', `/api/orders/${order.id}/cancel`)).status, 200);
  assert.equal((await request('POST', `/api/orders/${order.id}/payments/qris`)).status, 409);

  await sendWebhook(paidEvent(payment));
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(updated.orderStatus, 'CANCELLED');
  assert.equal(updated.paymentStatus, 'PAID');
  assert.equal(await prisma.activityLog.count({ where: { action: 'payment.paid_needs_review', entityId: payment.id } }), 1);
});

test('QR kedaluwarsa diganti dengan QR baru', async () => {
  const order = await createOrder();
  const first = await startPayment(order);
  await prisma.payment.update({ where: { id: first.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

  const second = await startPayment(order);
  const old = await prisma.payment.findUniqueOrThrow({ where: { id: first.id } });
  assert.notEqual(second.id, first.id);
  assert.equal(old.status, 'EXPIRED');
});

test('QRIS tidak bisa dipakai untuk pesanan metode saldo, transaksi tidak dikenal diabaikan', async () => {
  const order = await createOrder({ paymentMethod: 'WALLET' });
  assert.equal((await request('POST', `/api/orders/${order.id}/payments/qris`)).status, 409);

  const response = await sendWebhook({ event: 'transaction.paid', id: 'tidak-dikenal', amount: 1 });
  assert.equal(response.status, 200);
});
