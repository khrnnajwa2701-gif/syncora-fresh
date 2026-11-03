import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@profile-test.invalid';
const PASSWORD = 'password-lama-123';
let server;
let baseUrl;
let buyer;
let owner;
let admin;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
  await prisma.order.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.systemSetting.deleteMany({ where: { key: { in: ['storeName', 'supportContact'] } } });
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

async function request(method, path, { cookie, body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return {
    status: response.status,
    text,
    body: JSON.parse(text),
    cookie: (response.headers.getSetCookie()[0] ?? '').split(';')[0],
  };
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  buyer = await createUser('pro_buyer', 'BUYER');
  owner = await createUser('pro_owner', 'OWNER');
  admin = await createUser('pro_admin', 'ADMIN', ['order.read']);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('profil hanya mengubah kolom yang diizinkan', async () => {
  const valid = await request('PATCH', '/api/auth/profile', { cookie: buyer.cookie, body: { phone: '081234567890' } });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.user.phone, '081234567890');
  assert.equal(
    (await request('PATCH', '/api/auth/profile', { cookie: buyer.cookie, body: { phone: null, role: 'OWNER' } })).status,
    400,
  );
  assert.equal((await request('PATCH', '/api/auth/profile', { body: { phone: null } })).status, 401);
});

test('ganti password memutus sesi lama dan memakai password baru', async () => {
  const user = await createUser('pro_ganti', 'BUYER');
  const wrong = await request('POST', '/api/auth/change-password', {
    cookie: user.cookie,
    body: { currentPassword: 'password-keliru', newPassword: 'password-baru-123' },
  });
  assert.equal(wrong.status, 400);

  const changed = await request('POST', '/api/auth/change-password', {
    cookie: user.cookie,
    body: { currentPassword: PASSWORD, newPassword: 'password-baru-123' },
  });
  assert.equal(changed.status, 200);
  assert.equal((await request('GET', '/api/auth/me', { cookie: user.cookie })).status, 401);
  assert.equal((await request('GET', '/api/auth/me', { cookie: changed.cookie })).status, 200);

  const oldLogin = await request('POST', '/api/auth/login', { body: { email: user.email, password: PASSWORD } });
  assert.equal(oldLogin.status, 401);
});

test('cek transaksi tidak membocorkan data pembeli', async () => {
  const orderNumber = `SYN-20261104-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;
  await prisma.order.create({
    data: {
      orderNumber,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '10000',
      totalAmount: '10000',
      paymentMethod: 'QRIS',
    },
  });
  const found = await request('GET', `/api/public/transactions/${orderNumber}`);
  assert.equal(found.status, 200);
  assert.equal(found.body.transaction.orderStatus, 'PENDING');
  for (const secret of [buyer.username, buyer.email, 'destination', 'unitCost', 'userId']) {
    assert.equal(found.text.includes(secret), false);
  }
  assert.equal((await request('GET', '/api/public/transactions/SYN-20261104-0000000000')).status, 404);
  assert.equal((await request('GET', '/api/public/transactions/bukan-nomor')).status, 400);
});

test('pengaturan hanya untuk owner dan hanya kunci yang dikenal', async () => {
  const path = '/api/admin/settings';
  assert.equal((await request('PUT', path, { cookie: admin.cookie, body: { storeName: 'Nama' } })).status, 403);
  assert.equal((await request('PUT', path, { cookie: owner.cookie, body: { npayApiKey: 'rahasia' } })).status, 400);

  const saved = await request('PUT', path, { cookie: owner.cookie, body: { storeName: 'SYNCORA Tes', supportContact: 'wa 08123' } });
  assert.equal(saved.status, 200);
  const publicView = await request('GET', '/api/public/settings');
  assert.equal(publicView.body.settings.storeName, 'SYNCORA Tes');
});
