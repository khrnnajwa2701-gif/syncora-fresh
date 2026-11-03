import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@product-test.invalid';
const PREFIX = 'prod-test-';
const COST = '98765.43';
const adminPath = '/api/admin/products';
let server;
let baseUrl;
let category;
let hiddenCategory;
let ownerCookie;
let creatorCookie;
let buyerCookie;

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

async function createProduct(slug, overrides = {}) {
  const result = await request('POST', adminPath, {
    body: { categoryId: category.id, name: `ProdTest ${slug}`, slug: `${PREFIX}${slug}`, ...overrides },
    cookie: ownerCookie,
  });
  assert.equal(result.status, 201);
  return result.body.product;
}

async function createVariant(productId, overrides = {}) {
  const result = await request('POST', `${adminPath}/${productId}/variants`, {
    body: { name: '86 Diamonds', costPrice: COST, sellingPrice: '100000', ...overrides },
    cookie: ownerCookie,
  });
  assert.equal(result.status, 201);
  return result.body.variant;
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}aktif` } });
  hiddenCategory = await prisma.category.create({
    data: { name: 'Tersembunyi', slug: `${PREFIX}tersembunyi`, isActive: false },
  });
  ownerCookie = await createCookie('prod_owner', 'OWNER');
  creatorCookie = await createCookie('prod_creator', 'ADMIN', ['product.create']);
  buyerCookie = await createCookie('prod_buyer', 'BUYER');
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('harga modal tidak bocor ke publik', async () => {
  const product = await createProduct('modal', {
    inputFields: [{ key: 'userId', label: 'User ID', required: true }],
  });
  await createVariant(product.id);

  const list = await request('GET', `/api/products?q=${encodeURIComponent('ProdTest modal')}`);
  const detail = await request('GET', `/api/products/${PREFIX}modal`);

  assert.equal(list.status, 200);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.product.inputFields[0].key, 'userId');
  for (const text of [list.text, detail.text]) {
    assert.equal(text.includes('costPrice'), false);
    assert.equal(text.includes(COST), false);
  }
});

test('produk yang tidak layak dijual disembunyikan', async () => {
  await createProduct('tanpa-variant');

  const inactive = await createProduct('nonaktif', { isActive: false });
  await createVariant(inactive.id);

  const hiddenCat = await createProduct('kategori-mati', { categoryId: hiddenCategory.id });
  await createVariant(hiddenCat.id);

  const variantOff = await createProduct('variant-mati');
  await createVariant(variantOff.id, { isActive: false });

  for (const slug of ['tanpa-variant', 'nonaktif', 'kategori-mati', 'variant-mati']) {
    assert.equal((await request('GET', `/api/products/${PREFIX}${slug}`)).status, 404);
  }
});

test('pencarian dan filter kategori bekerja', async () => {
  const product = await createProduct('cari-unik');
  await createVariant(product.id);

  const found = await request('GET', '/api/products?q=cari-UNIK');
  assert.equal(found.body.products.length, 1);

  const filtered = await request('GET', `/api/products?category=${PREFIX}aktif&q=cari-unik`);
  assert.equal(filtered.body.products.length, 1);

  const otherCategory = await request('GET', `/api/products?category=${PREFIX}lain&q=cari-unik`);
  assert.equal(otherCategory.body.products.length, 0);
});

test('halaman dibatasi', async () => {
  const first = await createProduct('halaman-1');
  const second = await createProduct('halaman-2');
  await createVariant(first.id);
  await createVariant(second.id);

  const page = await request('GET', '/api/products?q=halaman&limit=1');
  assert.equal(page.body.products.length, 1);
  assert.equal(page.body.pagination.total, 2);
  assert.equal((await request('GET', '/api/products?limit=51')).status, 400);
});

test('panel admin melihat harga modal, yang lain ditolak', async () => {
  assert.equal((await request('GET', adminPath)).status, 401);
  assert.equal((await request('GET', adminPath, { cookie: buyerCookie })).status, 403);

  const product = await createProduct('panel');
  await createVariant(product.id);
  const result = await request('GET', adminPath, { cookie: ownerCookie });
  assert.equal(result.status, 200);
  assert.ok(result.text.includes(COST));
});

test('izin produk dicek per tindakan', async () => {
  const body = { categoryId: category.id, name: 'Dibuat Admin', slug: `${PREFIX}dibuat-admin` };
  const created = await request('POST', adminPath, { body, cookie: creatorCookie });
  assert.equal(created.status, 201);

  const path = `${adminPath}/${created.body.product.id}`;
  assert.equal((await request('GET', adminPath, { cookie: creatorCookie })).status, 403);
  assert.equal((await request('PATCH', path, { body: { name: 'Diubah' }, cookie: creatorCookie })).status, 403);
  assert.equal((await request('DELETE', path, { cookie: creatorCookie })).status, 403);
  assert.equal((await request('POST', adminPath, { body, cookie: buyerCookie })).status, 403);
});

test('harga yang salah ditolak saat membuat variant', async () => {
  const product = await createProduct('harga');
  const path = `${adminPath}/${product.id}/variants`;
  const invalid = [
    { name: 'Rugi', costPrice: '100', sellingPrice: '99.99' },
    { name: 'Nol', costPrice: '0', sellingPrice: '0' },
    { name: 'Minus', costPrice: '10', sellingPrice: '-1' },
    { name: 'Tiga Desimal', costPrice: '10', sellingPrice: '10.001' },
    { name: 'Angka Biasa', costPrice: 10, sellingPrice: 20 },
  ];
  for (const body of invalid) {
    assert.equal((await request('POST', path, { body, cookie: ownerCookie })).status, 400);
  }
});

test('mengubah salah satu harga tetap dicek dengan harga lama', async () => {
  const product = await createProduct('ubah-harga');
  const variant = await createVariant(product.id, { costPrice: '100', sellingPrice: '200' });
  const path = `${adminPath}/${product.id}/variants/${variant.id}`;

  const below = await request('PATCH', path, { body: { sellingPrice: '50' }, cookie: ownerCookie });
  assert.equal(below.status, 400);

  const raised = await request('PATCH', path, { body: { costPrice: '300' }, cookie: ownerCookie });
  assert.equal(raised.status, 400);

  const valid = await request('PATCH', path, { body: { sellingPrice: '250' }, cookie: ownerCookie });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.variant.sellingPrice, '250');
});

test('variant milik produk lain tidak bisa diubah', async () => {
  const owner = await createProduct('pemilik');
  const other = await createProduct('bukan-pemilik');
  const variant = await createVariant(owner.id);

  const result = await request('PATCH', `${adminPath}/${other.id}/variants/${variant.id}`, {
    body: { name: 'Disusupi' },
    cookie: ownerCookie,
  });
  assert.equal(result.status, 404);
});

test('produk bervariant tidak bisa dihapus sebelum variant dihapus', async () => {
  const product = await createProduct('hapus');
  const variant = await createVariant(product.id);
  const path = `${adminPath}/${product.id}`;

  assert.equal((await request('DELETE', path, { cookie: ownerCookie })).status, 409);
  assert.equal((await request('DELETE', `${path}/variants/${variant.id}`, { cookie: ownerCookie })).status, 200);
  assert.equal((await request('DELETE', path, { cookie: ownerCookie })).status, 200);
});

test('fulfillment otomatis belum bisa disetel', async () => {
  const result = await request('POST', adminPath, {
    body: {
      categoryId: category.id,
      name: 'Pura Pura Otomatis',
      slug: `${PREFIX}pura-pura`,
      fulfillmentType: 'AUTOMATIC',
    },
    cookie: ownerCookie,
  });
  assert.equal(result.status, 400);
});

test('slug ganda dan kategori tidak dikenal ditolak', async () => {
  await createProduct('slug-ganda');
  const duplicate = await request('POST', adminPath, {
    body: { categoryId: category.id, name: 'Ganda', slug: `${PREFIX}slug-ganda` },
    cookie: ownerCookie,
  });
  assert.equal(duplicate.status, 409);

  const unknown = await request('POST', adminPath, {
    body: {
      categoryId: '00000000-0000-4000-8000-000000000000',
      name: 'Tanpa Kategori',
      slug: `${PREFIX}tanpa-kategori`,
    },
    cookie: ownerCookie,
  });
  assert.equal(unknown.status, 409);
});
test('perubahan produk dan harga tercatat', async () => {
  const product = await createProduct('log');
  const variant = await createVariant(product.id);
  await request('PATCH', `${adminPath}/${product.id}/variants/${variant.id}`, {
    body: { sellingPrice: '110000' },
    cookie: ownerCookie,
  });

  const created = await prisma.activityLog.findFirst({ where: { action: 'product.create', entityId: product.id } });
  const updated = await prisma.activityLog.findFirst({ where: { action: 'variant.update', entityId: variant.id } });
  assert.ok(created);
  assert.deepEqual(updated.metadata, { fields: ['sellingPrice'] });
});
