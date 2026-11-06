import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { sentEmails } from '../src/integrations/email.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@reset-test.invalid';
const OLD_PASSWORD = 'password-lama-123';
const NEW_PASSWORD = 'password-baru-456';
let server;
let baseUrl;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.wallet.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, status = 'ACTIVE') {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'BUYER' } });
  return prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword(OLD_PASSWORD),
      roleId: role.id,
      status,
      wallet: { create: {} },
    },
    include: { role: true, userPermissions: { include: { permission: true } } },
  });
}

function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function waitForToken(email, count = 1) {
  for (let i = 0; i < 60; i += 1) {
    const mails = sentEmails.filter((mail) => mail.to === email);
    if (mails.length >= count) {
      return mails.at(-1).text.match(/#token=([a-f0-9]{64})/)[1];
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Email untuk ${email} tidak terkirim`);
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('jawaban lupa password sama untuk email terdaftar dan tidak terdaftar', async () => {
  const user = await createUser('reset_sama');
  const known = await post('/api/auth/forgot-password', { email: user.email });
  const unknown = await post('/api/auth/forgot-password', { email: `tidakada${DOMAIN}` });

  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(await known.json(), await unknown.json());

  await waitForToken(user.email);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(sentEmails.filter((mail) => mail.to === `tidakada${DOMAIN}`).length, 0);
});

test('akun nonaktif tidak mendapat email reset', async () => {
  const user = await createUser('reset_nonaktif', 'SUSPENDED');
  const response = await post('/api/auth/forgot-password', { email: user.email });
  assert.equal(response.status, 200);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(sentEmails.filter((mail) => mail.to === user.email).length, 0);
});

test('token disimpan sebagai hash dan berlaku sekitar 30 menit', async () => {
  const user = await createUser('reset_hash');
  await post('/api/auth/forgot-password', { email: user.email });
  const token = await waitForToken(user.email);
  const record = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });

  assert.notEqual(record.tokenHash, token);
  assert.equal(record.tokenHash.length, 64);
  const minutes = (record.expiresAt.getTime() - Date.now()) / 60000;
  assert.ok(minutes > 29 && minutes <= 30);
});

test('reset mengganti password, mengakhiri sesi lama, dan token hanya sekali pakai', async () => {
  const user = await createUser('reset_sukses');
  const oldSession = signSessionToken(user);
  await post('/api/auth/forgot-password', { email: user.email });
  const token = await waitForToken(user.email);

  const reset = await post('/api/auth/reset-password', { token, newPassword: NEW_PASSWORD });
  assert.equal(reset.status, 200);

  const oldLogin = await post('/api/auth/login', { email: user.email, password: OLD_PASSWORD });
  assert.equal(oldLogin.status, 401);
  const newLogin = await post('/api/auth/login', { email: user.email, password: NEW_PASSWORD });
  assert.equal(newLogin.status, 200);

  const me = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `${settings.sessionCookieName}=${oldSession}` },
  });
  assert.equal(me.status, 401);

  const reused = await post('/api/auth/reset-password', { token, newPassword: 'password-ketiga-789' });
  assert.equal(reused.status, 400);
});

test('dua reset bersamaan dengan token yang sama hanya berhasil satu', async () => {
  const user = await createUser('reset_bersamaan');
  await post('/api/auth/forgot-password', { email: user.email });
  const token = await waitForToken(user.email);

  const results = await Promise.all([
    post('/api/auth/reset-password', { token, newPassword: 'password-pertama-11' }),
    post('/api/auth/reset-password', { token, newPassword: 'password-kedua-22' }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});

test('token kedaluwarsa ditolak', async () => {
  const user = await createUser('reset_lewat');
  await post('/api/auth/forgot-password', { email: user.email });
  const token = await waitForToken(user.email);
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });

  const response = await post('/api/auth/reset-password', { token, newPassword: NEW_PASSWORD });
  assert.equal(response.status, 400);
});

test('permintaan baru membatalkan link lama', async () => {
  const user = await createUser('reset_ganti');
  await post('/api/auth/forgot-password', { email: user.email });
  const first = await waitForToken(user.email, 1);
  await post('/api/auth/forgot-password', { email: user.email });
  const second = await waitForToken(user.email, 2);

  assert.notEqual(first, second);
  assert.equal((await post('/api/auth/reset-password', { token: first, newPassword: NEW_PASSWORD })).status, 400);
  assert.equal((await post('/api/auth/reset-password', { token: second, newPassword: NEW_PASSWORD })).status, 200);
});

test('format token dan password baru divalidasi', async () => {
  assert.equal((await post('/api/auth/reset-password', { token: 'salah', newPassword: NEW_PASSWORD })).status, 400);
  assert.equal((await post('/api/auth/reset-password', { token: 'a'.repeat(64), newPassword: 'pendek' })).status, 400);
  assert.equal((await post('/api/auth/reset-password', { token: 'a'.repeat(64), newPassword: NEW_PASSWORD })).status, 400);
});

test('permintaan reset untuk satu email dibatasi', async () => {
  const email = `batas${DOMAIN}`;
  const statuses = [];
  for (let i = 0; i < 4; i += 1) {
    statuses.push((await post('/api/auth/forgot-password', { email })).status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});
