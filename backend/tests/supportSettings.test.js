import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@wa-test.invalid';
const KEYS = [
  'storeName', 'supportContact', 'support.ticket.enabled', 'support.whatsapp.enabled',
  'support.whatsapp.number', 'support.whatsapp.display_name', 'support.whatsapp.welcome_message',
  'support.operating_hours',
];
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
      passwordHash: await hashPassword('password-wa-12345'),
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
  u.owner = await createUser('wa_owner', 'OWNER');
  u.settingsAdmin = await createUser('wa_admin', 'ADMIN', ['system.settings']);
  u.plainAdmin = await createUser('wa_biasa', 'ADMIN', ['support.read']);
  u.buyer = await createUser('wa_buyer', 'BUYER');
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await prisma.systemSetting.deleteMany({ where: { key: { in: KEYS } } });
  for (const row of saved) {
    await prisma.systemSetting.create({
      data: { key: row.key, value: row.value, description: row.description, isPublic: row.isPublic },
    });
  }
  await cleanupUsers();
  server.close();
  await prisma.$disconnect();
});

test('nomor WhatsApp disimpan dalam format internasional', async () => {
  for (const input of ['0812-3456-7890', '+62 812 3456 7890', '6281234567890']) {
    const result = await api(u.owner, 'PUT', '/admin/settings', { 'support.whatsapp.number': input });
    assert.equal(result.status, 200, `${input}: ${JSON.stringify(result.body)}`);
    assert.equal(result.body.settings['support.whatsapp.number'], '6281234567890');
  }
});

test('nomor WhatsApp yang tidak valid ditolak', async () => {
  for (const input of ['12345', 'abc', '0812', '+1 202 555 0100']) {
    assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.whatsapp.number': input })).status, 400, input);
  }
});

test('tombol WhatsApp tidak bisa diaktifkan tanpa nomor', async () => {
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', {
    'support.whatsapp.enabled': false, 'support.whatsapp.number': '',
  })).status, 200);
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.whatsapp.enabled': true })).status, 400);

  const enabled = await api(u.owner, 'PUT', '/admin/settings', {
    'support.whatsapp.enabled': true,
    'support.whatsapp.number': '081234567890',
    'support.whatsapp.display_name': 'Admin SYNCORA',
    'support.whatsapp.welcome_message': 'Halo Admin SYNCORA, saya membutuhkan bantuan.',
    'support.operating_hours': 'Setiap hari 08.00-22.00 WIB',
  });
  assert.equal(enabled.status, 200);
});

test('pengaturan WhatsApp terbaca publik tanpa login', async () => {
  const result = await api(null, 'GET', '/public/settings');
  assert.equal(result.status, 200);
  assert.equal(result.body.settings['support.whatsapp.enabled'], true);
  assert.equal(result.body.settings['support.whatsapp.number'], '6281234567890');
  assert.equal(result.body.settings['support.operating_hours'], 'Setiap hari 08.00-22.00 WIB');
});

test('hanya Owner atau admin berizin yang bisa mengubah pengaturan', async () => {
  assert.equal((await api(u.buyer, 'PUT', '/admin/settings', { 'support.whatsapp.enabled': false })).status, 403);
  assert.equal((await api(u.plainAdmin, 'PUT', '/admin/settings', { 'support.whatsapp.enabled': false })).status, 403);
  assert.equal((await api(null, 'PUT', '/admin/settings', { 'support.whatsapp.enabled': false })).status, 401);
  assert.equal((await api(u.settingsAdmin, 'PUT', '/admin/settings', { 'support.operating_hours': 'Senin-Jumat' })).status, 200);
});

test('isi pengaturan lain divalidasi', async () => {
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.whatsapp.welcome_message': 'hai' })).status, 400);
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.whatsapp.enabled': 'ya' })).status, 400);
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.ticket.enabled': false })).status, 200);
  assert.equal((await api(u.owner, 'PUT', '/admin/settings', { 'support.ticket.enabled': true })).status, 200);
});

test('perubahan pengaturan tercatat di log aktivitas', async () => {
  const count = await prisma.activityLog.count({
    where: { action: 'system.settings.update', actor: { email: { endsWith: DOMAIN } } },
  });
  assert.ok(count >= 3);
});
