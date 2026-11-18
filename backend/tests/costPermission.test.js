import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@cost-test.invalid';
const PREFIX = 'cost-test-';
const COST = '98765.43';
const adminPath = '/api/admin/products';
const basePermissions = ['product.read', 'product.create', 'product.update', 'report.read'];
let server;
let baseUrl;
let category;
let product;
let variant;
let ownerCookie;
let noCostCookie;
let withCostCookie;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createCookie(name, roleName, permissionKeys = []) {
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
  return `${settings.sessionCookieName}=${signSessionToken(user)}`;
}

async function request(method, path, { body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, body: JSON.parse(text) };
}

before(async () => {
  await cleanup();
  await prisma.permission.findUniqueOrThrow({ where: { key: 'cost.read' } }).catch(() => {
    throw new Error('Izin cost.read belum ada. Jalankan: node --env-file=.env.test prisma/seed.js');
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  category = await prisma.category.create({ data: { name: 'Tes Modal', slug: `${PREFIX}kategori` } });
  ownerCookie = await createCookie('cost_owner', 'OWNER');
  noCostCookie = await createCookie('cost_no', 'ADMIN', basePermissions);
  withCostCookie = await createCookie('cost_yes', 'ADMIN', [...basePermissions, 'cost.read']);

  const created = await request('POST', adminPath, {
    body: { categoryId: category.id, name: 'Produk Modal', slug: `${PREFIX}produk` },
    cookie: ownerCookie,
  });
  assert.equal(created.status, 201);
  product = created.body.product;
  const addedVariant = await request('POST', `${adminPath}/${product.id}/variants`, {
    body: { name: '86 Diamonds', costPrice: COST, sellingPrice: '100000' },
    cookie: ownerCookie,
  });
  assert.equal(addedVariant.status, 201);
  variant = addedVariant.body.variant;
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('daftar produk admin menyembunyikan modal tanpa izin cost.read', async () => {
  const hidden = await request('GET', adminPath, { cookie: noCostCookie });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.text.includes('costPrice'), false);
  assert.equal(hidden.text.includes(COST), false);

  for (const cookie of [withCostCookie, ownerCookie]) {
    const shown = await request('GET', adminPath, { cookie });
    assert.equal(shown.status, 200);
    assert.ok(shown.text.includes(COST));
  }
});

test('membuat varian baru wajib punya izin cost.read', async () => {
  const body = { name: 'Varian Baru', costPrice: '1000', sellingPrice: '2000' };
  const path = `${adminPath}/${product.id}/variants`;
  assert.equal((await request('POST', path, { body, cookie: noCostCookie })).status, 403);
  assert.equal((await request('POST', path, { body, cookie: withCostCookie })).status, 201);
});

test('mengubah modal wajib cost.read, ubah data lain tetap boleh dan tidak menampilkan modal', async () => {
  const path = `${adminPath}/${product.id}/variants/${variant.id}`;
  assert.equal((await request('PATCH', path, { body: { costPrice: '1000' }, cookie: noCostCookie })).status, 403);

  const renamed = await request('PATCH', path, { body: { name: 'Nama Baru' }, cookie: noCostCookie });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.variant.name, 'Nama Baru');
  assert.equal(renamed.text.includes('costPrice'), false);

  const changed = await request('PATCH', path, { body: { costPrice: '90000' }, cookie: withCostCookie });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.variant.costPrice, '90000');
});

test('laporan penjualan menyembunyikan modal dan laba tanpa izin cost.read', async () => {
  const path = '/api/admin/reports/sales';
  const hidden = await request('GET', path, { cookie: noCostCookie });
  assert.equal(hidden.status, 200);
  assert.ok('revenue' in hidden.body.report);
  assert.equal('cost' in hidden.body.report, false);
  assert.equal('grossProfit' in hidden.body.report, false);

  const shown = await request('GET', path, { cookie: withCostCookie });
  assert.equal(shown.status, 200);
  assert.ok('cost' in shown.body.report);
  assert.ok('grossProfit' in shown.body.report);
});