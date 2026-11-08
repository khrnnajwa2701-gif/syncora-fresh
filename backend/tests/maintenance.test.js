import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@maintenance-test.invalid';
const PASSWORD = 'password-maint-123';
const KEYS = ['maintenance.enabled', 'maintenance.message'];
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
      passwordHash: await hashPassword(PASSWORD),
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
  saved = await prisma.systemSetting.findMany({ where: { key: { in: KEYS } } });
  await cleanupUsers();
  u.owner = await createUser('mt_owner', 'OWNER');
  u.admin = await createUser('mt_admin', 'ADMIN', ['order.read']);
  u.buyer = await createUser('mt_buyer', 'BUYER');
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await api(u.owner, 'PUT', '/admin/settings', { 'maintenance.enabled': false });
  await prisma.systemSetting.deleteMany({ where: { key: { in: KEYS } } });
  for (const row of saved) {
    await prisma.systemSetting.create({ data: { key: row.key, value: row.value, description: row.description, isPublic: row.isPublic } });
  }
  await cleanupUsers();
  server.close();
  await prisma.$disconnect();
});

test('hanya Owner atau admin berizin yang bisa menyalakan maintenance', async () => {
  assert.equal((await api(u.buyer, 'PUT', '/admin/settings', { 'maintenance.enabled': true })).status, 403);
  assert.equal((await api(u.admin, 'PUT', '/admin/settings', { 'maintenance.enabled': true })).status, 403);
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'maintenance.message': 'x'.repeat(301) })).status, 400);
});

test('saat maintenance, toko tertutup untuk pengunjung dan pembeli', async () => {
  const saved = await api(u.owner, 'PUT', '/admin/settings', {
    'maintenance.enabled': true,
    'maintenance.message': 'Sedang upgrade sistem, kembali jam 22.00 WIB.',
  });
  assert.equal(saved.status, 200);

  const visitor = await api(null, 'GET', '/products');
  assert.equal(visitor.status, 503);
  assert.equal(visitor.body.maintenance, true);
  assert.equal(visitor.body.message, 'Sedang upgrade sistem, kembali jam 22.00 WIB.');
  assert.equal((await api(u.buyer, 'GET', '/orders')).status, 503);
  assert.equal((await api(u.buyer, 'POST', '/orders', {})).status, 503);
});

test('saat maintenance, Owner dan admin tetap bisa bekerja', async () => {
  assert.equal((await api(u.owner, 'GET', '/products')).status, 200);
  assert.equal((await api(u.admin, 'GET', '/products')).status, 200);
  assert.equal((await api(u.owner, 'GET', '/admin/settings')).status, 200);

  const login = await api(null, 'POST', '/auth/login', { email: u.owner.email, password: PASSWORD });
  assert.equal(login.status, 200);
});

test('saat maintenance, cek kesehatan, pengaturan publik, dan webhook tetap jalan', async () => {
  assert.equal((await api(null, 'GET', '/health')).status, 200);
  const publicSettings = await api(null, 'GET', '/public/settings');
  assert.equal(publicSettings.status, 200);
  assert.equal(publicSettings.body.settings['maintenance.enabled'], true);
  const webhook = await fetch(`${baseUrl}/api/webhooks/digiflazz`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.notEqual(webhook.status, 503);
});

test('mematikan maintenance langsung membuka toko lagi', async () => {
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'maintenance.enabled': false })).status, 200);
  assert.equal((await api(null, 'GET', '/products')).status, 200);
  assert.equal((await api(u.buyer, 'GET', '/orders')).status, 200);
});
