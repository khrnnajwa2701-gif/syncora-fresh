import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { authenticate, requirePermission } from '../src/middleware/auth.js';
import { accountLimiter } from '../src/routes/auth.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@auth-test.invalid';
const PASSWORD = 'password-tes-123';
let server;
let guardedServer;
let baseUrl;
let guardedUrl;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.wallet.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

function listen(application) {
  return new Promise((resolve) => {
    const instance = application.listen(0, () => resolve(instance));
  });
}

async function request(method, path, { body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = response.headers.getSetCookie()[0] ?? '';
  return {
    status: response.status,
    body: await response.json(),
    setCookie,
    cookie: setCookie.split(';')[0],
  };
}

async function registerBuyer(name) {
  return request('POST', '/api/auth/register', {
    body: { username: name, email: `${name}${DOMAIN}`, password: PASSWORD },
  });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  return prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword(PASSWORD),
      roleId: role.id,
      userPermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
    },
  });
}

async function guardedStatus(user) {
  const cookie = `${settings.sessionCookieName}=${signSessionToken(user)}`;
  const response = await fetch(`${guardedUrl}/guarded`, { headers: { Cookie: cookie } });
  return response.status;
}

before(async () => {
  await cleanup();
  server = await listen(app);
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const guarded = express();
  guarded.use(cookieParser());
  guarded.get('/guarded', authenticate, requirePermission('product.create'), (req, res) => {
    res.json({ ok: true });
  });
  guarded.use(errorHandler);
  guardedServer = await listen(guarded);
  guardedUrl = `http://127.0.0.1:${guardedServer.address().port}`;
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => guardedServer.close(resolve));
});

test('register membuat BUYER dengan saldo 0 dan password teracak', async () => {
  const result = await registerBuyer('buyer_baru');
  assert.equal(result.status, 201);
  assert.equal(result.body.user.role, 'BUYER');
  assert.deepEqual(result.body.user.permissions, []);
  assert.equal(JSON.stringify(result.body).includes('passwordHash'), false);

  const user = await prisma.user.findUnique({
    where: { email: `buyer_baru${DOMAIN}` },
    include: { wallet: true },
  });
  assert.ok(user.passwordHash.startsWith('$argon2id$'));
  assert.equal(user.wallet.balance.toString(), '0');
});

test('cookie sesi memakai HttpOnly dan SameSite', async () => {
  const result = await registerBuyer('buyer_cookie');
  assert.match(result.setCookie, /HttpOnly/i);
  assert.match(result.setCookie, /SameSite=Lax/i);
});

test('register tidak bisa menyelipkan role', async () => {
  const result = await request('POST', '/api/auth/register', {
    body: { username: 'penyusup', email: `penyusup${DOMAIN}`, password: PASSWORD, role: 'OWNER' },
  });
  assert.equal(result.status, 400);
  assert.equal(await prisma.user.count({ where: { email: `penyusup${DOMAIN}` } }), 0);
});

test('email ganda ditolak, termasuk beda huruf besar', async () => {
  await registerBuyer('buyer_ganda');
  const result = await request('POST', '/api/auth/register', {
    body: { username: 'buyer_ganda2', email: `BUYER_GANDA${DOMAIN}`, password: PASSWORD },
  });
  assert.equal(result.status, 409);
});

test('data register yang tidak valid ditolak', async () => {
  const result = await request('POST', '/api/auth/register', {
    body: { username: 'a', email: 'bukan-email', password: '123' },
  });
  assert.equal(result.status, 400);
  assert.ok(result.body.errors.length >= 3);
});

test('login berhasil dan /me mengenali pengguna', async () => {
  await registerBuyer('buyer_login');
  const login = await request('POST', '/api/auth/login', {
    body: { email: `buyer_login${DOMAIN}`, password: PASSWORD },
  });
  assert.equal(login.status, 200);

  const me = await request('GET', '/api/auth/me', { cookie: login.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.username, 'buyer_login');
});

test('password salah dan email tidak dikenal memberi pesan yang sama', async () => {
  await registerBuyer('buyer_salah');
  const wrong = await request('POST', '/api/auth/login', {
    body: { email: `buyer_salah${DOMAIN}`, password: 'password-keliru' },
  });
  const unknown = await request('POST', '/api/auth/login', {
    body: { email: `tidak_ada${DOMAIN}`, password: 'password-keliru' },
  });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
});

test('token palsu ditolak', async () => {
  const user = await createUser('buyer_palsu', 'BUYER');
  const forged = jwt.sign({ tv: 0 }, 'kunci-orang-lain-yang-bukan-rahasia-kita', { subject: user.id });
  const unsigned = jwt.sign({ tv: 0 }, '', { subject: user.id, algorithm: 'none' });

  for (const token of [forged, unsigned, 'token-asal']) {
    const me = await request('GET', '/api/auth/me', {
      cookie: `${settings.sessionCookieName}=${token}`,
    });
    assert.equal(me.status, 401);
  }
  assert.equal((await request('GET', '/api/auth/me')).status, 401);
});

test('token lama tidak bisa dipakai setelah logout', async () => {
  const { cookie } = await registerBuyer('buyer_logout');
  const logout = await request('POST', '/api/auth/logout', { cookie });
  assert.equal(logout.status, 200);
  assert.equal((await request('GET', '/api/auth/me', { cookie })).status, 401);
});

test('akun nonaktif tidak bisa login dan sesinya berhenti', async () => {
  const { cookie } = await registerBuyer('buyer_nonaktif');
  await prisma.user.update({
    where: { email: `buyer_nonaktif${DOMAIN}` },
    data: { status: 'SUSPENDED' },
  });
  assert.equal((await request('GET', '/api/auth/me', { cookie })).status, 401);

  const login = await request('POST', '/api/auth/login', {
    body: { email: `buyer_nonaktif${DOMAIN}`, password: PASSWORD },
  });
  assert.equal(login.status, 403);
});

test('izin dicek per pengguna', async () => {
  assert.equal(await guardedStatus(await createUser('rbac_buyer', 'BUYER')), 403);
  assert.equal(await guardedStatus(await createUser('rbac_admin_tanpa', 'ADMIN', ['order.read'])), 403);
  assert.equal(await guardedStatus(await createUser('rbac_admin_punya', 'ADMIN', ['product.create'])), 200);
  assert.equal(await guardedStatus(await createUser('rbac_owner', 'OWNER')), 200);
});

test('buyer yang punya catatan izin tetap ditolak', async () => {
  const buyer = await createUser('rbac_buyer_izin', 'BUYER', ['product.create']);
  assert.equal(await guardedStatus(buyer), 403);
});

test('login gagal berulang dibatasi', async () => {
  let lastStatus;
  for (let attempt = 0; attempt < 11 && lastStatus !== 429; attempt += 1) {
    const result = await request('POST', '/api/auth/login', {
      body: { email: `tidak_ada${DOMAIN}`, password: 'password-keliru' },
    });
    lastStatus = result.status;
  }
  assert.equal(lastStatus, 429);
});
test('batas login per akun berlaku untuk akun itu saja', async () => {
  const limited = express();
  limited.use(express.json());
  limited.post('/login', accountLimiter, (req, res) => res.status(401).json({ message: 'salah' }));
  const instance = await listen(limited);
  const url = `http://127.0.0.1:${instance.address().port}/login`;
  const attempt = async (email) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return response.status;
  };

  for (let index = 0; index < 20; index += 1) {
    assert.equal(await attempt(`Korban${DOMAIN}`), 401);
  }
  assert.equal(await attempt(`korban${DOMAIN}`), 429);
  assert.equal(await attempt(`akun_lain${DOMAIN}`), 401);
  await new Promise((resolve) => instance.close(resolve));
});
