import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@cost-access-test.invalid';
const PREFIX = 'cost-test-';
const COST = '98765.43';
const productsPath = '/api/admin/products';
const reportPath = '/api/admin/reports/sales';
let server;
let baseUrl;
let product;
let variant;
let owner;
let viewer;
let editor;
let costEditor;
let reporter;
let costReporter;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  await prisma.activityLog.deleteMany({ where: { actorId: { in: users.map((user) => user.id) } } });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createCookie(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  assert.equal(permissions.length, permissionKeys.length, 'Izin belum ada di database tes. Jalankan: node --env-file=.env.test prisma/seed.js');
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

function seedList(name) {
  const source = readFileSync(new URL('../prisma/seed.js', import.meta.url), 'utf8');
  const block = source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  assert.ok(block, `daftar ${name} tidak ditemukan di prisma/seed.js`);
  return [...block[1].matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((match) => match[1]);
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const category = await prisma.category.create({ data: { name: 'Tes Modal', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({
    data: { name: 'Produk Tes Modal', slug: `${PREFIX}produk`, categoryId: category.id },
  });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Nominal Tes', costPrice: COST, sellingPrice: '100000' },
  });
  owner = await createCookie('cost_owner', 'OWNER');
  viewer = await createCookie('cost_viewer', 'ADMIN', ['product.read']);
  editor = await createCookie('cost_editor', 'ADMIN', ['product.read', 'product.update']);
  costEditor = await createCookie('cost_cost_editor', 'ADMIN', ['product.update', 'cost.read']);
  reporter = await createCookie('cost_reporter', 'ADMIN', ['report.read']);
  costReporter = await createCookie('cost_cost_reporter', 'ADMIN', ['report.read', 'cost.read']);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('cost.read terdaftar di seed dan tidak ikut izin bawaan Admin', () => {
  assert.ok(seedList('permissions').includes('cost.read'));
  assert.equal(seedList('adminPermissions').includes('cost.read'), false);
});

test('panel produk menyembunyikan harga modal tanpa cost.read', async () => {
  const hidden = await request('GET', productsPath, { cookie: viewer });
  assert.equal(hidden.status, 200);
  assert.ok(hidden.text.includes('Nominal Tes'), 'variant tetap tampil');
  assert.ok(hidden.text.includes('100000'), 'harga jual tetap tampil');
  assert.equal(hidden.text.includes('costPrice'), false);
  assert.equal(hidden.text.includes(COST), false);

  const shown = await request('GET', productsPath, { cookie: owner });
  assert.equal(shown.status, 200);
  assert.ok(shown.text.includes(COST));
});

test('Owner selalu bisa melihat modal, dan admin yang diberi cost.read juga', async () => {
  const reader = await createCookie('cost_reader', 'ADMIN', ['product.read', 'cost.read']);
  const result = await request('GET', productsPath, { cookie: reader });
  assert.equal(result.status, 200);
  assert.ok(result.text.includes(COST));
});

test('mengubah atau membuat harga modal butuh cost.read', async () => {
  const path = `${productsPath}/${product.id}/variants`;
  const create = { name: 'Baru', costPrice: '50000', sellingPrice: '60000' };
  assert.equal((await request('POST', path, { body: create, cookie: editor })).status, 403);
  assert.equal(
    (await request('PATCH', `${path}/${variant.id}`, { body: { costPrice: '1' }, cookie: editor })).status,
    403,
  );

  const stored = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
  assert.equal(stored.costPrice.toString(), COST, 'modal tidak berubah setelah ditolak');
});

test('mengubah data lain tetap boleh, tetapi jawabannya tanpa harga modal', async () => {
  const path = `${productsPath}/${product.id}/variants/${variant.id}`;
  const result = await request('PATCH', path, { body: { sellingPrice: '120000' }, cookie: editor });
  assert.equal(result.status, 200);
  assert.equal(result.body.variant.sellingPrice, '120000');
  assert.equal(result.text.includes('costPrice'), false);
  assert.equal(result.text.includes(COST), false);
});

test('pemegang cost.read boleh mengubah modal dan melihatnya di jawaban', async () => {
  const path = `${productsPath}/${product.id}/variants`;
  const changed = await request('PATCH', `${path}/${variant.id}`, { body: { costPrice: '90000' }, cookie: costEditor });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.variant.costPrice, '90000');

  const created = await request('POST', path, {
    body: { name: 'Dibuat Pemegang Izin', costPrice: '50000', sellingPrice: '60000' },
    cookie: costEditor,
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.variant.costPrice, '50000');
});

test('laporan penjualan menyembunyikan modal dan laba tanpa cost.read', async () => {
  const hidden = await request('GET', reportPath, { cookie: reporter });
  assert.equal(hidden.status, 200);
  assert.ok('revenue' in hidden.body.report, 'pendapatan tetap tampil');
  assert.ok('successfulOrders' in hidden.body.report);
  assert.equal('cost' in hidden.body.report, false);
  assert.equal('grossProfit' in hidden.body.report, false);
  assert.equal(hidden.text.includes('grossProfit'), false);

  for (const cookie of [owner, costReporter]) {
    const shown = await request('GET', reportPath, { cookie });
    assert.equal(shown.status, 200);
    assert.ok('cost' in shown.body.report);
    assert.ok('grossProfit' in shown.body.report);
  }
});
