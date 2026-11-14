import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { digiflazzMock } from '../src/integrations/digiflazz.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@adminprov-test.invalid';
let server;
let baseUrl;
let owner;
let buyer;
let admin;
let orderItem;
let orderNumber;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.digiflazz.mode, 'mock', 'Tes Digiflazz hanya boleh memakai mode mock');

async function cleanup() {
  const orderWhere = { user: { email: { endsWith: DOMAIN } } };
  await prisma.orderItem.deleteMany({ where: { order: orderWhere } });
  await prisma.order.deleteMany({ where: orderWhere });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: 'adminprov-' } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: 'adminprov-' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'adminprov-' } } });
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
  owner = await createUser('aprov_owner', 'OWNER');
  buyer = await createUser('aprov_buyer', 'BUYER');
  admin = await createUser('aprov_admin', 'ADMIN', ['order.read', 'transaction.read']);

  const category = await prisma.category.create({ data: { name: 'Uji Provider', slug: `adminprov-${randomUUID()}` } });
  const product = await prisma.product.create({
    data: { name: 'Pulsa Uji', slug: `adminprov-${randomUUID()}`, categoryId: category.id },
  });
  const variant = await prisma.productVariant.create({
    data: { productId: product.id, name: '10rb', costPrice: '9500', sellingPrice: '10500' },
  });
  orderNumber = `TES-${randomUUID()}`;
  const order = await prisma.order.create({
    data: {
      orderNumber,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '10500',
      totalAmount: '10500',
      paymentMethod: 'QRIS',
      items: {
        create: {
          productId: product.id,
          variantId: variant.id,
          destination: { phone: '087800001230' },
          productSnapshot: { productName: 'Pulsa Uji', variantName: '10rb' },
          unitPrice: '10500',
          unitCost: '9500',
          lineTotal: '10500',
        },
      },
    },
    include: { items: true },
  });
  orderItem = order.items[0];
  await prisma.providerLog.createMany({
    data: [
      { orderItemId: orderItem.id, action: 'topup', status: 'Sukses', rc: '00', message: 'Transaksi Sukses', price: '9500' },
      { orderItemId: orderItem.id, action: 'topup', status: 'Gagal', rc: '02', message: 'Transaksi Gagal' },
    ],
  });
});

after(async () => {
  digiflazzMock.reset();
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('menu Digiflazz hanya untuk pemilik (provider.settings)', async () => {
  for (const path of ['/api/admin/provider/balance', '/api/admin/provider/logs']) {
    assert.equal((await request(path, null)).status, 401);
    assert.equal((await request(path, buyer)).status, 403);
    assert.equal((await request(path, admin)).status, 403);
    assert.equal((await request(path, owner)).status, 200);
  }
});

test('saldo deposit tampil dan memberi peringatan saat di bawah batas', async () => {
  digiflazzMock.setBalance(500000);
  const ok = await request('/api/admin/provider/balance', owner);
  assert.equal(ok.body.ok, true);
  assert.equal(ok.body.balance, 500000);
  assert.equal(ok.body.low, false);
  assert.equal(ok.body.mode, 'mock');

  digiflazzMock.setBalance(settings.digiflazz.lowBalance - 1);
  const low = await request('/api/admin/provider/balance', owner);
  assert.equal(low.body.low, true);
});

test('gagal cek saldo tidak membocorkan detail error', async () => {
  digiflazzMock.setNetworkFailure(true);
  const result = await request('/api/admin/provider/balance', owner);
  digiflazzMock.setNetworkFailure(false);
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.balance, null);
  assert.equal(result.text.includes('mock terputus'), false);
});

test('log transaksi memuat nomor pesanan dan bisa difilter status', async () => {
  const all = await request('/api/admin/provider/logs?limit=50', owner);
  const mine = all.body.logs.filter((log) => log.orderNumber === orderNumber);
  assert.equal(mine.length, 2);
  assert.equal(mine[0].productName, 'Pulsa Uji');
  assert.ok(all.body.statuses.includes('Sukses'));

  const failed = await request('/api/admin/provider/logs?status=Gagal&limit=50', owner);
  assert.ok(failed.body.logs.every((log) => log.status === 'Gagal'));
  assert.ok(failed.body.logs.some((log) => log.orderNumber === orderNumber));

  assert.equal((await request('/api/admin/provider/logs?limit=500', owner)).status, 400);
});
