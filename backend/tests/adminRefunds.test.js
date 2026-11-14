import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@adminrefund-test.invalid';
let server;
let baseUrl;
let owner;
let buyer;
let processor;
let outsider;
let orderNumber;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const orderWhere = { user: { email: { endsWith: DOMAIN } } };
  await prisma.refund.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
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

async function request(path, user) {
  const response = await fetch(`${baseUrl}${path}`, { headers: user ? { Cookie: user.cookie } : {} });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) : null };
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('arf_owner', 'OWNER');
  buyer = await createUser('arf_buyer', 'BUYER');
  processor = await createUser('arf_processor', 'ADMIN', ['refund.process']);
  outsider = await createUser('arf_outsider', 'ADMIN', ['order.read']);

  orderNumber = `TES-${randomUUID()}`;
  const order = await prisma.order.create({
    data: {
      orderNumber,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '12000',
      totalAmount: '12000',
      paymentMethod: 'QRIS',
      paymentStatus: 'REFUNDED',
      orderStatus: 'REFUNDED',
    },
  });
  await prisma.refund.create({
    data: {
      orderId: order.id,
      userId: buyer.id,
      amount: '12000',
      reason: 'Pengiriman produk gagal',
      status: 'COMPLETED',
      completedAt: new Date(),
      idempotencyKey: `refund:order:${order.id}`,
    },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('daftar refund hanya untuk staf dengan izin refund.process', async () => {
  const path = '/api/admin/refunds';
  assert.equal((await request(path, null)).status, 401);
  assert.equal((await request(path, buyer)).status, 403);
  assert.equal((await request(path, outsider)).status, 403);
  assert.equal((await request(path, processor)).status, 200);
  assert.equal((await request(path, owner)).status, 200);
});

test('daftar refund memuat nomor pesanan, pembeli, dan ringkasan tanpa data sensitif', async () => {
  const result = await request('/api/admin/refunds?limit=50', processor);
  const row = result.body.refunds.find((item) => item.orderNumber === orderNumber);
  assert.equal(row.username, 'arf_buyer');
  assert.equal(row.reason, 'Pengiriman produk gagal');
  assert.equal(row.status, 'COMPLETED');
  assert.equal(result.text.includes(DOMAIN), false);
  assert.equal(result.text.includes('idempotencyKey'), false);
  assert.ok(result.body.summary.completedCount >= 1);
  assert.ok(Number(result.body.summary.completedAmount) >= 12000);
});

test('filter status dan validasi parameter', async () => {
  const failed = await request('/api/admin/refunds?status=FAILED&limit=50', processor);
  assert.equal(failed.body.refunds.some((item) => item.orderNumber === orderNumber), false);
  const done = await request('/api/admin/refunds?status=COMPLETED&limit=50', processor);
  assert.ok(done.body.refunds.some((item) => item.orderNumber === orderNumber));
  assert.equal((await request('/api/admin/refunds?status=ASAL', processor)).status, 400);
  assert.equal((await request('/api/admin/refunds?limit=500', processor)).status, 400);
});
