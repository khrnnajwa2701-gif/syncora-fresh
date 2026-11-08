import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@konten-test.invalid';
let server;
let baseUrl;
let saved;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanupUsers() {
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
  await prisma.wallet.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-konten-1'),
      roleId: role.id,
      ...(roleName === 'BUYER' ? { wallet: { create: {} } } : {}),
      userPermissions: { create: permissions.map((permission) => ({ permissionId: permission.id })) },
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

async function api(user, method, path, body) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

before(async () => {
  saved = await prisma.contentPage.findMany();
  await prisma.contentPage.updateMany({ data: { isPublished: false } });
  await cleanupUsers();
  u.owner = await createUser('kt_owner', 'OWNER');
  u.editor = await createUser('kt_editor', 'ADMIN', ['content.manage']);
  u.admin = await createUser('kt_admin', 'ADMIN', ['support.read']);
  u.buyer = await createUser('kt_buyer', 'BUYER');
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const page of saved) {
    await prisma.contentPage.update({
      where: { slug: page.slug },
      data: { title: page.title, body: page.body, isPublished: page.isPublished },
    });
  }
  await cleanupUsers();
  server.close();
  await prisma.$disconnect();
});

test('empat halaman konten tersedia tapi tersembunyi sampai diisi', async () => {
  const all = await api(u.owner, 'GET', '/admin/pages');
  assert.equal(all.status, 200);
  assert.deepEqual(all.body.pages.map((page) => page.slug), ['tentang', 'kontak', 'syarat-ketentuan', 'kebijakan-privasi']);
  assert.equal((await api(null, 'GET', '/pages')).body.pages.length, 0);
  assert.equal((await api(null, 'GET', '/pages/tentang')).status, 404);
});

test('halaman tidak bisa ditampilkan kalau isinya masih kosong', async () => {
  await api(u.owner, 'PATCH', '/admin/pages/kontak', { body: '' });
  assert.equal((await api(u.owner, 'PATCH', '/admin/pages/kontak', { isPublished: true })).status, 400);
});

test('halaman yang diisi dan ditampilkan bisa dibaca publik', async () => {
  const body = 'SYNCORA adalah toko produk digital.\n\nBaris kedua <script>alert(1)</script>.';
  const saved = await api(u.editor, 'PATCH', '/admin/pages/tentang', { title: 'Tentang Kami', body, isPublished: true });
  assert.equal(saved.status, 200);

  const list = await api(null, 'GET', '/pages');
  assert.deepEqual(list.body.pages, [{ slug: 'tentang', title: 'Tentang Kami' }]);
  const page = await api(null, 'GET', '/pages/tentang');
  assert.equal(page.status, 200);
  assert.equal(page.body.page.body, body);

  assert.equal((await api(u.editor, 'PATCH', '/admin/pages/tentang', { isPublished: false })).status, 200);
  assert.equal((await api(null, 'GET', '/pages/tentang')).status, 404);
});

test('hanya yang punya izin content.manage bisa mengubah halaman', async () => {
  assert.equal((await api(null, 'PATCH', '/admin/pages/tentang', { title: 'Coba' })).status, 401);
  assert.equal((await api(u.buyer, 'PATCH', '/admin/pages/tentang', { title: 'Coba' })).status, 403);
  assert.equal((await api(u.admin, 'GET', '/admin/pages')).status, 403);
});

test('alamat dan isi halaman divalidasi', async () => {
  assert.equal((await api(u.owner, 'PATCH', '/admin/pages/tidak-ada', { title: 'Judul baru' })).status, 404);
  assert.equal((await api(u.owner, 'PATCH', '/admin/pages/Bukan_Slug', { title: 'Judul baru' })).status, 400);
  assert.equal((await api(u.owner, 'PATCH', '/admin/pages/tentang', {})).status, 400);
  assert.equal((await api(u.owner, 'PATCH', '/admin/pages/tentang', { slug: 'lain' })).status, 400);
});

test('perubahan halaman tercatat di log aktivitas', async () => {
  const count = await prisma.activityLog.count({ where: { action: 'content.update', actor: { email: { endsWith: DOMAIN } } } });
  assert.ok(count >= 2);
});
