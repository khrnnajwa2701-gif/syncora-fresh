import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@faq-test.invalid';
const TAG = 'TESFAQ';
let server;
let baseUrl;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.faqArticle.deleteMany({ where: { title: { startsWith: TAG } } });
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
      passwordHash: await hashPassword('password-faq-12345'),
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
  await cleanup();
  u.owner = await createUser('faq_owner', 'OWNER');
  u.editor = await createUser('faq_editor', 'ADMIN', ['faq.manage']);
  u.admin = await createUser('faq_admin', 'ADMIN', ['support.read']);
  u.buyer = await createUser('faq_buyer', 'BUYER');
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('izin faq.manage tersedia dan dimiliki Owner', async () => {
  assert.ok(await prisma.permission.findUnique({ where: { key: 'faq.manage' } }));
  assert.equal((await api(u.owner, 'GET', '/admin/faqs')).status, 200);
});

test('FAQ dikelola sesuai izin', async () => {
  const body = { title: `${TAG} Cara deposit`, category: 'Deposit', content: 'Buka menu Saldo lalu isi nominal.' };
  assert.equal((await api(null, 'POST', '/admin/faqs', body)).status, 401);
  assert.equal((await api(u.buyer, 'POST', '/admin/faqs', body)).status, 403);
  assert.equal((await api(u.admin, 'POST', '/admin/faqs', body)).status, 403);

  const created = await api(u.editor, 'POST', '/admin/faqs', body);
  assert.equal(created.status, 201);
  const id = created.body.faq.id;

  const updated = await api(u.editor, 'PATCH', `/admin/faqs/${id}`, { content: 'Buka menu Saldo, isi nominal, lalu bayar QRIS.' });
  assert.equal(updated.status, 200);
  assert.match(updated.body.faq.content, /bayar QRIS/);

  assert.equal((await api(u.editor, 'DELETE', `/admin/faqs/${id}`)).status, 200);
  assert.equal((await api(u.editor, 'DELETE', `/admin/faqs/${id}`)).status, 404);
});

test('hanya FAQ yang tampil yang terlihat publik, dan bisa dicari', async () => {
  const token = `${TAG}KATAUNIK`;
  await api(u.owner, 'POST', '/admin/faqs', { title: `${TAG} Tampil`, category: 'Umum', content: `Isi berisi ${token}.`, sortOrder: 2 });
  await api(u.owner, 'POST', '/admin/faqs', { title: `${TAG} Disembunyikan`, category: 'Umum', content: `Isi rahasia ${token}.`, isPublished: false });
  await api(u.owner, 'POST', '/admin/faqs', { title: `${TAG} Urutan pertama`, category: 'Umum', content: `Isi pertama ${token}.`, sortOrder: 1 });

  const search = await api(null, 'GET', `/faqs?q=${token.toLowerCase()}`);
  assert.equal(search.status, 200);
  assert.deepEqual(search.body.faqs.map((item) => item.title), [`${TAG} Urutan pertama`, `${TAG} Tampil`]);

  const all = await api(null, 'GET', '/faqs');
  assert.ok(!all.body.faqs.some((item) => item.title === `${TAG} Disembunyikan`));

  const admin = await api(u.owner, 'GET', '/admin/faqs');
  assert.ok(admin.body.faqs.some((item) => item.title === `${TAG} Disembunyikan`));
});

test('isi FAQ divalidasi', async () => {
  assert.equal((await api(u.owner, 'POST', '/admin/faqs', { title: 'abc', category: 'U', content: 'x' })).status, 400);
  assert.equal((await api(u.owner, 'PATCH', '/admin/faqs/bukan-uuid', { title: 'Judul cukup panjang' })).status, 400);
  assert.equal((await api(u.owner, 'GET', `/faqs?q=${'a'.repeat(101)}`)).status, 400);
});

test('perubahan FAQ tercatat di log aktivitas', async () => {
  const actions = await prisma.activityLog.findMany({
    where: { action: { startsWith: 'faq.' }, actor: { email: { endsWith: DOMAIN } } },
    select: { action: true },
  });
  const kinds = new Set(actions.map((item) => item.action));
  for (const action of ['faq.create', 'faq.update', 'faq.delete']) assert.ok(kinds.has(action), action);
});
