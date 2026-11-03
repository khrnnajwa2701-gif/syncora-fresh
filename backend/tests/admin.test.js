import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@admin-test.invalid';
const PASSWORD = 'password-admin-tes-123';
let server;
let baseUrl;
let owner;
let buyer;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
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
      userPermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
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
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('adm_owner', 'OWNER');
  buyer = await createUser('adm_buyer', 'BUYER');
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('dashboard hanya untuk yang berizin', async () => {
  assert.equal((await request('GET', '/api/admin/dashboard')).status, 401);
  assert.equal((await request('GET', '/api/admin/dashboard', { cookie: buyer.cookie })).status, 403);

  const result = await request('GET', '/api/admin/dashboard', { cookie: owner.cookie });
  assert.equal(result.status, 200);
  assert.equal(typeof result.body.stats.buyers, 'number');
});

test('daftar user tidak membocorkan password', async () => {
  const result = await request('GET', '/api/admin/users?q=adm_buyer', { cookie: owner.cookie });
  assert.equal(result.status, 200);
  assert.equal(result.body.users.length, 1);
  assert.equal(result.text.includes('passwordHash'), false);
  assert.equal(result.text.includes('password_hash'), false);
  assert.equal(result.text.includes('$argon2'), false);
});

test('owner membuat admin dengan izin dasar', async () => {
  const result = await request('POST', '/api/admin/admins', {
    body: { username: 'adm_baru', email: `adm_baru${DOMAIN}`, password: PASSWORD },
    cookie: owner.cookie,
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.user.role, 'ADMIN');
  assert.equal(result.body.user.permissions.length, 11);
  assert.equal(result.body.user.permissions.includes('admin.manage'), false);
});

test('izin khusus owner, izin palsu, dan password pendek ditolak', async () => {
  const invalid = [
    { username: 'adm_a', email: `adm_a${DOMAIN}`, password: PASSWORD, permissions: ['payment.settings'] },
    { username: 'adm_b', email: `adm_b${DOMAIN}`, password: PASSWORD, permissions: ['izin.palsu'] },
    { username: 'adm_c', email: `adm_c${DOMAIN}`, password: 'pendek' },
  ];
  for (const body of invalid) {
    assert.equal((await request('POST', '/api/admin/admins', { body, cookie: owner.cookie })).status, 400);
  }
  assert.equal(await prisma.user.count({ where: { username: { in: ['adm_a', 'adm_b', 'adm_c'] } } }), 0);
});

test('admin biasa tidak bisa membuat admin', async () => {
  const admin = await createUser('adm_biasa', 'ADMIN', ['user.read']);
  const result = await request('POST', '/api/admin/admins', {
    body: { username: 'adm_susup', email: `adm_susup${DOMAIN}`, password: PASSWORD },
    cookie: admin.cookie,
  });
  assert.equal(result.status, 403);
});

test('izin per admin langsung berlaku dan dibatasi', async () => {
  const admin = await createUser('adm_izin', 'ADMIN', ['order.read']);
  const path = `/api/admin/admins/${admin.id}/permissions`;
  const before403 = await request('GET', '/api/admin/users', { cookie: admin.cookie });
  assert.equal(before403.status, 403);

  const updated = await request('PUT', path, { body: { permissions: ['user.read'] }, cookie: owner.cookie });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.user.permissions, ['user.read']);
  assert.equal((await request('GET', '/api/admin/users', { cookie: admin.cookie })).status, 200);

  const selfGrant = await request('PUT', path, { body: { permissions: ['user.manage'] }, cookie: admin.cookie });
  assert.equal(selfGrant.status, 403);

  const ownerOnly = await request('PUT', path, { body: { permissions: ['system.settings'] }, cookie: owner.cookie });
  assert.equal(ownerOnly.status, 400);

  const notAdmin = await request('PUT', `/api/admin/admins/${buyer.id}/permissions`, {
    body: { permissions: ['user.read'] },
    cookie: owner.cookie,
  });
  assert.equal(notAdmin.status, 400);
});

test('aturan mengubah status akun', async () => {
  const manager = await createUser('adm_manager', 'ADMIN', ['user.manage']);
  const otherAdmin = await createUser('adm_lain', 'ADMIN', ['order.read']);
  const target = await createUser('adm_target', 'BUYER');
  const path = (id) => `/api/admin/users/${id}/status`;
  const suspend = { status: 'SUSPENDED' };

  const suspended = await request('PATCH', path(target.id), { body: suspend, cookie: manager.cookie });
  assert.equal(suspended.status, 200);
  assert.equal((await request('GET', '/api/auth/me', { cookie: target.cookie })).status, 401);

  assert.equal((await request('PATCH', path(otherAdmin.id), { body: suspend, cookie: manager.cookie })).status, 403);
  assert.equal((await request('PATCH', path(owner.id), { body: suspend, cookie: manager.cookie })).status, 403);
  assert.equal((await request('PATCH', path(manager.id), { body: suspend, cookie: manager.cookie })).status, 400);
  assert.equal((await request('PATCH', path(otherAdmin.id), { body: suspend, cookie: owner.cookie })).status, 200);
});

test('tindakan penting tercatat tanpa password', async () => {
  const created = await request('POST', '/api/admin/admins', {
    body: { username: 'adm_log', email: `adm_log${DOMAIN}`, password: PASSWORD },
    cookie: owner.cookie,
  });
  assert.equal(created.status, 201);

  const logs = await request('GET', '/api/admin/activity-logs?limit=50', { cookie: owner.cookie });
  assert.equal(logs.status, 200);
  const entry = logs.body.logs.find((log) => log.entityId === created.body.user.id);
  assert.equal(entry.action, 'admin.create');
  assert.equal(entry.actor.username, 'adm_owner');
  assert.equal(logs.text.includes(PASSWORD), false);

  assert.equal((await request('GET', '/api/admin/activity-logs', { cookie: buyer.cookie })).status, 403);
});