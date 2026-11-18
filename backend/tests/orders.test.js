import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@order-test.invalid';
const PREFIX = 'order-test-';
const COST = '87654.32';
let server;
let baseUrl;
let buyer;
let otherBuyer;
let owner;
let readerAdmin;
let category;
let product;
let variant;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const where = { user: { email: { endsWith: DOMAIN } } };
  await prisma.orderItem.deleteMany({ where: { order: where } });
  await prisma.order.deleteMany({ where });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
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

async function request(method, path, { body, cookie, key } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, body: JSON.parse(text) };
}

const validBody = () => ({
  paymentMethod: 'QRIS',
  items: [{ variantId: variant.id, destination: { userId: '12345', zoneId: '6789' } }],
});

const placeOrder = (body = validBody(), user = buyer, key = randomUUID()) =>
  request('POST', '/api/orders', { body, cookie: user.cookie, key });

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  buyer = await createUser('ord_buyer', 'BUYER');
  otherBuyer = await createUser('ord_buyer_lain', 'BUYER');
  owner = await createUser('ord_owner', 'OWNER');
  readerAdmin = await createUser('ord_admin', 'ADMIN', ['order.read']);
  category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({
    data: {
      name: 'Produk Tes',
      slug: `${PREFIX}produk`,
      categoryId: category.id,
      inputFields: [
        { key: 'userId', label: 'User ID', required: true },
        { key: 'zoneId', label: 'Zone ID', required: true },
      ],
    },
  });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: '86 Diamonds', costPrice: COST, sellingPrice: '100000' },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('pesanan baru memakai harga server dan belum dibayar', async () => {
  const result = await placeOrder();
  assert.equal(result.status, 201);
  assert.equal(result.body.order.totalAmount, '100000');
  assert.equal(result.body.order.orderStatus, 'PENDING');
  assert.equal(result.body.order.paymentStatus, 'UNPAID');
  assert.match(result.body.order.orderNumber, /^SYN-\d{8}-[0-9A-F]{10}$/);
  assert.equal(result.text.includes('unitCost'), false);
  assert.equal(result.text.includes(COST), false);
});

test('harga atau status dari browser ditolak', async () => {
  const body = validBody();
  body.items[0].unitPrice = '1';
  assert.equal((await placeOrder(body)).status, 400);
  assert.equal((await placeOrder({ ...validBody(), totalAmount: '1' })).status, 400);
  assert.equal((await placeOrder({ ...validBody(), paymentStatus: 'PAID' })).status, 400);
});

test('permintaan yang diulang tidak membuat pesanan ganda', async () => {
  const key = randomUUID();
  const first = await placeOrder(validBody(), buyer, key);
  const second = await placeOrder(validBody(), buyer, key);
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(second.body.order.id, first.body.order.id);
});

test('Idempotency-Key yang sama dengan isi berbeda ditolak', async () => {
  const key = randomUUID();
  const first = await placeOrder(validBody(), buyer, key);
  assert.equal(first.status, 201);

  const otherDestination = validBody();
  otherDestination.items[0].destination.zoneId = '1111';
  assert.equal((await placeOrder(otherDestination, buyer, key)).status, 422);
  assert.equal((await placeOrder({ ...validBody(), paymentMethod: 'WALLET' }, buyer, key)).status, 422);
  assert.equal((await placeOrder({ ...validBody(), voucherCode: 'TIDAKADA-123' }, buyer, key)).status, 422);

  const reordered = validBody();
  reordered.items[0].destination = { zoneId: '6789', userId: '12345' };
  const replay = await placeOrder(reordered, buyer, key);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.order.id, first.body.order.id);
});

test('permintaan bersamaan hanya membuat satu pesanan', async () => {
  const key = randomUUID();
  const results = await Promise.all(Array.from({ length: 5 }, () => placeOrder(validBody(), buyer, key)));
  const ids = new Set(results.map((result) => result.body.order.id));
  assert.equal(ids.size, 1);
  assert.equal(await prisma.order.count({ where: { userId: buyer.id, idempotencyKey: key } }), 1);
});

test('Idempotency-Key wajib ada', async () => {
  const result = await request('POST', '/api/orders', { body: validBody(), cookie: buyer.cookie });
  assert.equal(result.status, 400);
});

test('Idempotency-Key yang sama dengan isi berbeda ditolak', async () => {
  const key = `idem-beda-${randomUUID()}`;
  const first = await request('POST', '/api/orders', { body: validBody(), cookie: buyer.cookie, key });
  assert.equal(first.status, 201);

  const changed = { ...validBody(), paymentMethod: 'WALLET' };
  const rejected = await request('POST', '/api/orders', { body: changed, cookie: buyer.cookie, key });
  assert.equal(rejected.status, 422);

  const replay = await request('POST', '/api/orders', { body: validBody(), cookie: buyer.cookie, key });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.order.id, first.body.order.id);
  assert.equal(Object.hasOwn(replay.body.order, 'requestHash'), false);
  assert.equal(await prisma.order.count({ where: { userId: buyer.id, idempotencyKey: key } }), 1);
});

test('data tujuan dicek sesuai produk', async () => {
  const destinations = [
    { userId: '12345' },
    { userId: '12345', zoneId: '6789', phone: '08123456789' },
    { userId: 'ada spasi', zoneId: '6789' },
    { userId: '<script>', zoneId: '6789' },
  ];
  for (const destination of destinations) {
    const body = { paymentMethod: 'QRIS', items: [{ variantId: variant.id, destination }] };
    assert.equal((await placeOrder(body)).status, 400);
  }
});

test('pesanan lebih dari satu item ditolak', async () => {
  const item = validBody().items[0];
  const result = await placeOrder({ paymentMethod: 'QRIS', items: [item, item] });
  assert.equal(result.status, 400);
});

test('produk yang tidak tersedia tidak bisa dipesan', async () => {
  await prisma.productVariant.update({ where: { id: variant.id }, data: { stockStatus: 'OUT_OF_STOCK' } });
  assert.equal((await placeOrder()).status, 400);
  await prisma.productVariant.update({ where: { id: variant.id }, data: { stockStatus: 'AVAILABLE' } });

  await prisma.product.update({ where: { id: product.id }, data: { isActive: false } });
  assert.equal((await placeOrder()).status, 400);
  await prisma.product.update({ where: { id: product.id }, data: { isActive: true } });

  const unknown = { paymentMethod: 'QRIS', items: [{ variantId: randomUUID(), destination: {} }] };
  assert.equal((await placeOrder(unknown)).status, 400);
});

test('riwayat pesanan tidak berubah saat harga berubah', async () => {
  const { body } = await placeOrder();
  await prisma.productVariant.update({ where: { id: variant.id }, data: { sellingPrice: '120000' } });
  const detail = await request('GET', `/api/orders/${body.order.id}`, { cookie: buyer.cookie });
  await prisma.productVariant.update({ where: { id: variant.id }, data: { sellingPrice: '100000' } });

  assert.equal(detail.body.order.totalAmount, '100000');
  assert.equal(detail.body.order.items[0].productSnapshot.variantName, '86 Diamonds');
});

test('pembeli hanya bisa melihat pesanan sendiri', async () => {
  const { body } = await placeOrder();
  const path = `/api/orders/${body.order.id}`;
  assert.equal((await request('GET', path, { cookie: buyer.cookie })).status, 200);
  assert.equal((await request('GET', path, { cookie: otherBuyer.cookie })).status, 404);
  assert.equal((await request('POST', `${path}/cancel`, { cookie: otherBuyer.cookie })).status, 404);

  const list = await request('GET', '/api/orders', { cookie: otherBuyer.cookie });
  assert.equal(list.body.orders.some((order) => order.id === body.order.id), false);
});

test('pesanan hanya bisa dibatalkan sekali dan sebelum dibayar', async () => {
  const first = await placeOrder();
  const path = `/api/orders/${first.body.order.id}/cancel`;
  const cancelled = await request('POST', path, { cookie: buyer.cookie });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.order.orderStatus, 'CANCELLED');
  assert.equal((await request('POST', path, { cookie: buyer.cookie })).status, 409);

  const second = await placeOrder();
  await prisma.order.update({
    where: { id: second.body.order.id },
    data: { paymentStatus: 'PAID', orderStatus: 'PAID' },
  });
  const paidPath = `/api/orders/${second.body.order.id}/cancel`;
  assert.equal((await request('POST', paidPath, { cookie: buyer.cookie })).status, 409);
});

test('pesanan hanya untuk pembeli yang sudah login', async () => {
  assert.equal((await request('GET', '/api/orders')).status, 401);
  assert.equal((await placeOrder(validBody(), owner)).status, 403);
});

test('panel pesanan mengikuti izin dan tidak menampilkan modal', async () => {
  await placeOrder();
  assert.equal((await request('GET', '/api/admin/orders', { cookie: buyer.cookie })).status, 403);

  const result = await request('GET', '/api/admin/orders?limit=50', { cookie: readerAdmin.cookie });
  assert.equal(result.status, 200);
  assert.ok(result.body.orders.length > 0);
  assert.equal(result.text.includes('unitCost'), false);
  assert.equal(result.text.includes(COST), false);
});