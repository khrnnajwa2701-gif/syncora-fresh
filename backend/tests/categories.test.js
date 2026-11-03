import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@category-test.invalid';
const PREFIX = 'cat-test-';
let server;
let baseUrl;
let ownerCookie;
let adminCookie;
let otherAdminCookie;
let buyerCookie;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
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
  return { status: response.status, body: await response.json() };
}

const adminPath = '/api/admin/categories';

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  ownerCookie = await createCookie('cat_owner', 'OWNER');
  adminCookie = await createCookie('cat_admin', 'ADMIN', ['category.manage']);
  otherAdminCookie = await createCookie('cat_admin_lain', 'ADMIN', ['order.read']);
  buyerCookie = await createCookie('cat_buyer', 'BUYER');
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('publik hanya melihat kategori aktif', async () => {
  await prisma.category.createMany({
    data: [
      { name: 'Aktif', slug: `${PREFIX}aktif` },
      { name: 'Nonaktif', slug: `${PREFIX}nonaktif`, isActive: false },
    ],
  });
  const result = await request('GET', '/api/categories');
  const slugs = result.body.categories.map((category) => category.slug);
  assert.equal(result.status, 200);
  assert.ok(slugs.includes(`${PREFIX}aktif`));
  assert.equal(slugs.includes(`${PREFIX}nonaktif`), false);
});

test('panel kategori menolak yang belum login', async () => {
  assert.equal((await request('GET', adminPath)).status, 401);
});

test('buyer dan admin tanpa izin ditolak', async () => {
  const body = { name: 'Terlarang', slug: `${PREFIX}terlarang` };
  assert.equal((await request('POST', adminPath, { body, cookie: buyerCookie })).status, 403);
  assert.equal((await request('POST', adminPath, { body, cookie: otherAdminCookie })).status, 403);
  assert.equal(await prisma.category.count({ where: { slug: body.slug } }), 0);
});

test('admin berizin bisa membuat kategori dengan slug otomatis', async () => {
  const result = await request('POST', adminPath, {
    body: { name: 'Cat Test Game Online' },
    cookie: adminCookie,
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.category.slug, `${PREFIX}game-online`);
});

test('data tidak valid ditolak', async () => {
  const invalid = [
    { name: 'A' },
    { name: 'Slug Salah', slug: 'Slug Salah' },
    { name: 'Ikon Berbahaya', iconUrl: 'javascript:alert(1)' },
    { name: 'Kolom Asing', slug: `${PREFIX}asing`, isAdmin: true },
  ];
  for (const body of invalid) {
    assert.equal((await request('POST', adminPath, { body, cookie: ownerCookie })).status, 400);
  }
});

test('slug ganda ditolak', async () => {
  const body = { name: 'Ganda', slug: `${PREFIX}ganda` };
  assert.equal((await request('POST', adminPath, { body, cookie: ownerCookie })).status, 201);
  assert.equal((await request('POST', adminPath, { body, cookie: ownerCookie })).status, 409);
});

test('kategori bisa diubah dan disembunyikan', async () => {
  const created = await request('POST', adminPath, {
    body: { name: 'Diubah', slug: `${PREFIX}diubah` },
    cookie: ownerCookie,
  });
  const updated = await request('PATCH', `${adminPath}/${created.body.category.id}`, {
    body: { name: 'Sudah Diubah', isActive: false },
    cookie: ownerCookie,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.category.name, 'Sudah Diubah');

  const list = await request('GET', '/api/categories');
  assert.equal(list.body.categories.some((c) => c.slug === `${PREFIX}diubah`), false);
});

test('kategori kosong bisa dihapus, yang punya produk ditolak', async () => {
  const empty = await request('POST', adminPath, {
    body: { name: 'Kosong', slug: `${PREFIX}kosong` },
    cookie: ownerCookie,
  });
  const removed = await request('DELETE', `${adminPath}/${empty.body.category.id}`, { cookie: ownerCookie });
  assert.equal(removed.status, 200);

  const used = await request('POST', adminPath, {
    body: { name: 'Terpakai', slug: `${PREFIX}terpakai` },
    cookie: ownerCookie,
  });
  await prisma.product.create({
    data: { name: 'Produk Tes', slug: `${PREFIX}produk`, categoryId: used.body.category.id },
  });
  const blocked = await request('DELETE', `${adminPath}/${used.body.category.id}`, { cookie: ownerCookie });
  assert.equal(blocked.status, 409);
});

test('id tidak valid dan tidak dikenal ditangani', async () => {
  const body = { name: 'Apa Saja' };
  const invalid = await request('PATCH', `${adminPath}/bukan-uuid`, { body, cookie: ownerCookie });
  assert.equal(invalid.status, 400);

  const unknown = await request('PATCH', `${adminPath}/00000000-0000-4000-8000-000000000000`, {
    body,
    cookie: ownerCookie,
  });
  assert.equal(unknown.status, 404);
});