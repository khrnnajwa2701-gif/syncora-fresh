import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { expireStaleOrders } from '../src/services/order.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@voucher-test.invalid';
const PREFIX = 'voucher-test-';
const CODE_PREFIX = 'VTES-';
const adminPath = '/api/admin/vouchers';
let server;
let baseUrl;
let owner;
let buyers;
let product;
let variant;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const where = { user: { email: { endsWith: DOMAIN } } };
  await prisma.orderItem.deleteMany({ where: { order: where } });
  await prisma.order.deleteMany({ where });
  await prisma.activityLog.deleteMany({ where: { action: 'order.expired' } });
  await prisma.voucher.deleteMany({ where: { code: { startsWith: CODE_PREFIX } } });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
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
  return { status: response.status, body: await response.json() };
}

function createVoucher(code, data = {}) {
  return prisma.voucher.create({
    data: { code: `${CODE_PREFIX}${code}`, discountType: 'FIXED', discountValue: '10000', ...data },
  });
}

const orderBody = (code) => ({
  paymentMethod: 'QRIS',
  voucherCode: code,
  items: [{ variantId: variant.id, destination: {} }],
});

const placeOrder = (code, user = buyers[0], key = randomUUID()) =>
  request('POST', '/api/orders', { user, key, body: orderBody(code) });

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('vou_owner', 'OWNER');
  buyers = [];
  for (let index = 0; index < 6; index += 1) {
    buyers.push(await createUser(`vou_buyer_${index}`, 'BUYER'));
  }
  const category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({ data: { name: 'Tes', slug: `${PREFIX}produk`, categoryId: category.id } });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Nominal', costPrice: '90000', sellingPrice: '100000' },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('diskon persen dibatasi maksimal dan dihitung di server', async () => {
  const voucher = await createVoucher('PERSEN', { discountType: 'PERCENT', discountValue: '25', maxDiscount: '15000' });
  const result = await placeOrder(voucher.code);
  assert.equal(result.status, 201);
  assert.equal(result.body.order.subtotal, '100000');
  assert.equal(result.body.order.discountAmount, '15000');
  assert.equal(result.body.order.totalAmount, '85000');
});

test('nilai diskon dari browser ditolak', async () => {
  const body = { ...orderBody(undefined), discountAmount: '99999' };
  const result = await request('POST', '/api/orders', { user: buyers[0], key: randomUUID(), body });
  assert.equal(result.status, 400);
});

test('total tidak pernah menjadi nol', async () => {
  const voucher = await createVoucher('BESAR', { discountValue: '999999' });
  const result = await placeOrder(voucher.code);
  assert.equal(result.status, 201);
  assert.equal(result.body.order.totalAmount, '1');
});

test('voucher tidak sah ditolak', async () => {
  const past = new Date(Date.now() - 60000);
  const future = new Date(Date.now() + 60000);
  const cases = [
    await createVoucher('MATI', { isActive: false }),
    await createVoucher('LEWAT', { endsAt: past }),
    await createVoucher('BELUM', { startsAt: future }),
    await createVoucher('MINIMUM', { minPurchase: '200000' }),
  ];
  for (const voucher of cases) {
    assert.equal((await placeOrder(voucher.code)).status, 400);
    const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
    assert.equal(current.usedCount, 0);
  }
  assert.equal((await placeOrder(`${CODE_PREFIX}TIDAK-ADA`)).status, 400);
});

test('pemesanan bersamaan tidak bisa melebihi kuota', async () => {
  const voucher = await createVoucher('REBUTAN', { usageLimit: 1 });
  const results = await Promise.all(buyers.slice(0, 5).map((buyer) => placeOrder(voucher.code, buyer)));
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(results.filter((result) => result.status === 400).length, 4);
  const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(current.usedCount, 1);
});

test('batas per akun berlaku dan kembali saat pesanan dibatalkan', async () => {
  const voucher = await createVoucher('PERAKUN', { usagePerUser: 1, usageLimit: 5 });
  const first = await placeOrder(voucher.code, buyers[5]);
  assert.equal(first.status, 201);
  assert.equal((await placeOrder(voucher.code, buyers[5])).status, 400);

  await request('POST', `/api/orders/${first.body.order.id}/cancel`, { user: buyers[5] });
  const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(current.usedCount, 0);
  assert.equal((await placeOrder(voucher.code, buyers[5])).status, 201);
});

test('permintaan yang diulang hanya memakai kuota sekali', async () => {
  const voucher = await createVoucher('ULANG', { usageLimit: 5 });
  const key = randomUUID();
  const first = await placeOrder(voucher.code, buyers[1], key);
  const second = await placeOrder(voucher.code, buyers[1], key);
  assert.equal(second.body.order.id, first.body.order.id);
  const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(current.usedCount, 1);
});

test('pratinjau menghitung tanpa memakai kuota', async () => {
  const voucher = await createVoucher('PRATINJAU', { usageLimit: 1 });
  const result = await request('POST', '/api/vouchers/preview', {
    user: buyers[2],
    body: { code: voucher.code, variantId: variant.id },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.discount, '10000');
  assert.equal(result.body.total, '90000');
  const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(current.usedCount, 0);
});

test('kelola voucher mengikuti izin dan aturan', async () => {
  const body = { code: `${CODE_PREFIX}baru`, discountType: 'PERCENT', discountValue: '10' };
  assert.equal((await request('POST', adminPath, { user: buyers[0], body })).status, 403);

  const created = await request('POST', adminPath, { user: owner, body });
  assert.equal(created.status, 201);
  assert.equal(created.body.voucher.code, `${CODE_PREFIX}BARU`);
  assert.equal((await request('POST', adminPath, { user: owner, body })).status, 409);

  const invalid = [
    { ...body, code: `${CODE_PREFIX}A`, discountValue: '101' },
    { ...body, code: `${CODE_PREFIX}B`, discountValue: '0' },
    {
      ...body,
      code: `${CODE_PREFIX}C`,
      startsAt: '2030-01-02T00:00:00.000Z',
      endsAt: '2030-01-01T00:00:00.000Z',
    },
  ];
  for (const item of invalid) {
    assert.equal((await request('POST', adminPath, { user: owner, body: item })).status, 400);
  }
});

test('voucher yang sudah dipakai tidak bisa dihapus', async () => {
  const used = await createVoucher('TERPAKAI');
  await placeOrder(used.code, buyers[3]);
  assert.equal((await request('DELETE', `${adminPath}/${used.id}`, { user: owner })).status, 409);

  const unused = await createVoucher('KOSONG');
  assert.equal((await request('DELETE', `${adminPath}/${unused.id}`, { user: owner })).status, 200);
});
test('pesanan belum dibayar kedaluwarsa dan kuota voucher kembali', async () => {
  const voucher = await createVoucher('KEDALUWARSA', { usageLimit: 5 });
  const created = await placeOrder(voucher.code, buyers[4]);
  await prisma.order.update({
    where: { id: created.body.order.id },
    data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
  });

  await expireStaleOrders();
  const order = await prisma.order.findUniqueOrThrow({ where: { id: created.body.order.id } });
  const current = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(order.orderStatus, 'CANCELLED');
  assert.equal(current.usedCount, 0);
});

