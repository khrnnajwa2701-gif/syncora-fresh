import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@engagement-test.invalid';
const PREFIX = 'engage-test-';
let server;
let baseUrl;
let owner;
let reviewer;
let buyer;
let otherBuyer;
let product;
let variant;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const userIds = users.map((user) => user.id);
  const where = { userId: { in: userIds } };
  await prisma.activityLog.deleteMany({ where: { actorId: { in: userIds } } });
  await prisma.review.deleteMany({ where });
  await prisma.walletTransaction.deleteMany({ where: { wallet: where } });
  await prisma.refund.deleteMany({ where });
  await prisma.orderItem.deleteMany({ where: { order: where } });
  await prisma.order.deleteMany({ where });
  await prisma.wallet.deleteMany({ where });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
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

function createOrder(user, { orderStatus = 'SUCCESS', fulfillmentStatus = 'SUCCESS' } = {}) {
  return prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: user.id,
      subtotal: '100000',
      totalAmount: '100000',
      paymentMethod: 'QRIS',
      paymentStatus: 'PAID',
      orderStatus,
      items: {
        create: {
          productId: product.id,
          variantId: variant.id,
          destination: {},
          productSnapshot: { productName: product.name, variantName: variant.name },
          unitPrice: '100000',
          unitCost: '90000',
          lineTotal: '100000',
          fulfillmentStatus,
        },
      },
    },
    include: { items: true },
  });
}

async function request(method, path, { user, body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, body: JSON.parse(text) };
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('eng_owner', 'OWNER');
  reviewer = await createUser('eng_admin', 'ADMIN', ['review.manage']);
  buyer = await createUser('eng_buyer', 'BUYER');
  otherBuyer = await createUser('eng_buyer_lain', 'BUYER');
  const category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({ data: { name: 'Produk Tes', slug: `${PREFIX}produk`, categoryId: category.id } });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Nominal', costPrice: '90000', sellingPrice: '100000' },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('review hanya untuk pesanan sendiri yang berhasil, dan hanya sekali', async () => {
  const done = await createOrder(buyer);
  const orderItemId = done.items[0].id;
  const body = { orderItemId, rating: 5, comment: 'Cepat' };

  assert.equal((await request('POST', '/api/reviews', { body })).status, 401);
  assert.equal((await request('POST', '/api/reviews', { user: otherBuyer, body })).status, 404);
  assert.equal((await request('POST', '/api/reviews', { user: buyer, body: { ...body, rating: 6 } })).status, 400);
  assert.equal((await request('POST', '/api/reviews', { user: buyer, body })).status, 201);
  assert.equal((await request('POST', '/api/reviews', { user: buyer, body })).status, 409);

  const processing = await createOrder(buyer, { orderStatus: 'PROCESSING', fulfillmentStatus: 'PROCESSING' });
  const notReady = { orderItemId: processing.items[0].id, rating: 5 };
  assert.equal((await request('POST', '/api/reviews', { user: buyer, body: notReady })).status, 409);
});

test('review tampil setelah disetujui, dan nama disamarkan', async () => {
  const done = await createOrder(buyer);
  const created = await request('POST', '/api/reviews', {
    user: buyer,
    body: { orderItemId: done.items[0].id, rating: 4, comment: 'Mantap' },
  });
  const path = `/api/reviews/product/${PREFIX}produk`;
  let list = await request('GET', path);
  assert.equal(list.body.reviews.some((review) => review.id === created.body.review.id), false);

  const adminPath = `/api/admin/reviews/${created.body.review.id}`;
  assert.equal((await request('PATCH', adminPath, { user: buyer, body: { status: 'APPROVED' } })).status, 403);
  assert.equal((await request('PATCH', adminPath, { user: reviewer, body: { status: 'APPROVED' } })).status, 200);

  list = await request('GET', path);
  const review = list.body.reviews.find((item) => item.id === created.body.review.id);
  assert.equal(review.name, 'en*******');
  assert.equal(list.text.includes('eng_buyer'), false);
  assert.equal(list.text.includes(DOMAIN), false);
});

test('notifikasi hanya bisa dibaca pemiliknya', async () => {
  const notification = await prisma.notification.create({
    data: { userId: buyer.id, title: 'Tes', message: 'Pesan tes' },
  });
  const other = await request('GET', '/api/notifications', { user: otherBuyer });
  assert.equal(other.body.notifications.some((item) => item.id === notification.id), false);
  assert.equal((await request('POST', `/api/notifications/${notification.id}/read`, { user: otherBuyer })).status, 404);

  const before = await request('GET', '/api/notifications', { user: buyer });
  assert.ok(before.body.unread >= 1);
  assert.equal((await request('POST', `/api/notifications/${notification.id}/read`, { user: buyer })).status, 200);
  assert.equal((await request('POST', '/api/notifications/read-all', { user: buyer })).status, 200);
  const afterRead = await request('GET', '/api/notifications', { user: buyer });
  assert.equal(afterRead.body.unread, 0);
  assert.equal((await request('GET', '/api/notifications')).status, 401);
});

test('refund mengirim notifikasi ke pembeli', async () => {
  const order = await createOrder(buyer, { orderStatus: 'PAID', fulfillmentStatus: 'PENDING' });
  const result = await request('POST', `/api/admin/orders/${order.id}/refund`, {
    user: owner,
    body: { reason: 'Tes notifikasi' },
  });
  assert.equal(result.status, 201);
  const list = await request('GET', '/api/notifications', { user: buyer });
  assert.ok(list.body.notifications.some((item) => item.message.includes(order.orderNumber)));
});

test('laba kotor dihitung tanpa selisih pecahan desimal', async () => {
  const order = await createOrder(otherBuyer);
  const createdAt = new Date('2001-02-03T04:05:06.000Z');
  await prisma.order.update({ where: { id: order.id }, data: { createdAt, totalAmount: '0.30' } });
  await prisma.orderItem.updateMany({ where: { orderId: order.id }, data: { unitCost: '0.10' } });

  const query = '?from=2001-02-03T00:00:00.000Z&to=2001-02-04T00:00:00.000Z';
  const result = await request('GET', `/api/admin/reports/sales${query}`, { user: owner });
  assert.equal(result.status, 200);
  assert.equal(result.body.report.revenue, 0.3);
  assert.equal(result.body.report.cost, 0.1);
  assert.equal(result.body.report.grossProfit, 0.2);
});

test('laporan menghitung penjualan berhasil dan mengikuti izin', async () => {
  const path = '/api/admin/reports/sales';
  assert.equal((await request('GET', path, { user: buyer })).status, 403);
  assert.equal((await request('GET', path, { user: reviewer })).status, 403);

  const before = await request('GET', path, { user: owner });
  await createOrder(otherBuyer);
  await createOrder(otherBuyer, { orderStatus: 'PROCESSING', fulfillmentStatus: 'PROCESSING' });
  const after = await request('GET', path, { user: owner });

  assert.equal(after.body.report.successfulOrders - before.body.report.successfulOrders, 1);
  assert.equal(after.body.report.revenue - before.body.report.revenue, 100000);
  assert.equal(after.body.report.cost - before.body.report.cost, 90000);
  assert.equal(after.body.report.grossProfit - before.body.report.grossProfit, 10000);

  const wrong = '?from=2030-01-02T00:00:00.000Z&to=2030-01-01T00:00:00.000Z';
  assert.equal((await request('GET', `${path}${wrong}`, { user: owner })).status, 400);
});