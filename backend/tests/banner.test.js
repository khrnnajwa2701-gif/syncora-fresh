import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { unlink } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { BANNER_DIR } from '../src/services/banner.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@banner-test.invalid';
const TAG = 'TESBANNER';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 5)]);
let server;
let baseUrl;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const rows = await prisma.banner.findMany({ where: { title: { startsWith: TAG } } });
  await Promise.all(rows.filter((row) => row.imageKey).map((row) => unlink(join(BANNER_DIR, row.imageKey)).catch(() => {})));
  await prisma.banner.deleteMany({ where: { title: { startsWith: TAG } } });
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
      passwordHash: await hashPassword('password-banner-1'),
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

async function upload(user, id, buffer, type) {
  const response = await fetch(`${baseUrl}/api/admin/banners/${id}/image`, {
    method: 'PUT',
    headers: { 'Content-Type': type, Cookie: user.cookie },
    body: buffer,
  });
  return { status: response.status, body: JSON.parse(await response.text()) };
}

before(async () => {
  await cleanup();
  u.owner = await createUser('bn_owner', 'OWNER');
  u.editor = await createUser('bn_editor', 'ADMIN', ['banner.manage']);
  u.admin = await createUser('bn_admin', 'ADMIN', ['support.read']);
  u.buyer = await createUser('bn_buyer', 'BUYER');
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('banner dikelola sesuai izin banner.manage', async () => {
  const body = { title: `${TAG} Promo` };
  assert.equal((await api(null, 'POST', '/admin/banners', body)).status, 401);
  assert.equal((await api(u.buyer, 'POST', '/admin/banners', body)).status, 403);
  assert.equal((await api(u.admin, 'POST', '/admin/banners', body)).status, 403);
  assert.equal((await api(u.editor, 'POST', '/admin/banners', body)).status, 201);
  assert.equal((await api(u.owner, 'GET', '/admin/banners')).status, 200);
});

test('banner aktif dan gambarnya tampil untuk publik', async () => {
  const created = await api(u.editor, 'POST', '/admin/banners', {
    title: `${TAG} Diskon`, description: 'Diskon akhir pekan', linkUrl: '/produk', sortOrder: 1,
  });
  const id = created.body.banner.id;
  const uploaded = await upload(u.editor, id, PNG, 'image/png');
  assert.equal(uploaded.status, 200);
  assert.equal(uploaded.body.banner.hasImage, true);
  assert.equal(uploaded.body.banner.imageKey, undefined);

  const list = await api(null, 'GET', '/banners');
  const item = list.body.banners.find((banner) => banner.id === id);
  assert.equal(item.linkUrl, '/produk');
  assert.equal(item.hasImage, true);

  const image = await fetch(`${baseUrl}/api/banners/${id}/image`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.ok(Buffer.from(await image.arrayBuffer()).equals(PNG));
});

test('banner nonaktif tidak tampil untuk publik', async () => {
  const created = await api(u.owner, 'POST', '/admin/banners', { title: `${TAG} Rahasia`, isActive: false });
  const id = created.body.banner.id;
  await upload(u.owner, id, PNG, 'image/png');

  const list = await api(null, 'GET', '/banners');
  assert.ok(!list.body.banners.some((banner) => banner.id === id));
  assert.equal((await fetch(`${baseUrl}/api/banners/${id}/image`)).status, 404);
  const preview = await fetch(`${baseUrl}/api/admin/banners/${id}/image`, { headers: { Cookie: u.owner.cookie } });
  assert.equal(preview.status, 200);
});

test('link banner divalidasi supaya aman', async () => {
  for (const linkUrl of ['javascript:alert(1)', '//situs-lain.com', 'http://tidak-aman.com', 'data:text/html,hai']) {
    assert.equal((await api(u.owner, 'POST', '/admin/banners', { title: `${TAG} Link`, linkUrl })).status, 400, linkUrl);
  }
  for (const linkUrl of ['/produk/contoh-free-fire', 'https://syncora.web.id/bantuan', '']) {
    assert.equal((await api(u.owner, 'POST', '/admin/banners', { title: `${TAG} Link oke`, linkUrl })).status, 201, linkUrl);
  }
});

test('gambar banner divalidasi dan file lama dibersihkan', async () => {
  const created = await api(u.owner, 'POST', '/admin/banners', { title: `${TAG} Gambar` });
  const id = created.body.banner.id;

  assert.equal((await upload(u.owner, id, Buffer.from('<svg></svg>'), 'image/png')).status, 400);
  assert.equal((await upload(u.owner, id, Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), 'image/png')).status, 413);

  await upload(u.owner, id, PNG, 'image/png');
  const first = await prisma.banner.findUniqueOrThrow({ where: { id } });
  await upload(u.owner, id, PNG, 'image/png');
  const second = await prisma.banner.findUniqueOrThrow({ where: { id } });
  assert.notEqual(first.imageKey, second.imageKey);
  await assert.rejects(access(join(BANNER_DIR, first.imageKey)));
  await access(join(BANNER_DIR, second.imageKey));

  assert.equal((await api(u.owner, 'DELETE', `/admin/banners/${id}`)).status, 200);
  await assert.rejects(access(join(BANNER_DIR, second.imageKey)));
  assert.equal((await api(u.owner, 'DELETE', `/admin/banners/${id}`)).status, 404);
});

test('perubahan banner tercatat di log aktivitas', async () => {
  const actions = await prisma.activityLog.findMany({
    where: { action: { startsWith: 'banner.' }, actor: { email: { endsWith: DOMAIN } } },
    select: { action: true },
  });
  const kinds = new Set(actions.map((item) => item.action));
  for (const action of ['banner.create', 'banner.image', 'banner.delete']) assert.ok(kinds.has(action), action);
});
