import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';

const DOMAIN = '@login-test.invalid';
const PASSWORD = 'password-login-123';
let server;
let baseUrl;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.wallet.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

function login(email, password) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

before(async () => {
  await cleanup();
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'BUYER' } });
  await prisma.user.create({
    data: {
      username: 'login_nama',
      email: `login_nama${DOMAIN}`,
      passwordHash: await hashPassword(PASSWORD),
      roleId: role.id,
      wallet: { create: {} },
    },
  });
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('bisa masuk dengan email atau username', async () => {
  assert.equal((await login(`login_nama${DOMAIN}`, PASSWORD)).status, 200);
  assert.equal((await login('login_nama', PASSWORD)).status, 200);
  assert.equal((await login('LOGIN_NAMA', PASSWORD)).status, 200);
});

test('username salah dan password salah memberi pesan yang sama', async () => {
  const wrongPassword = await login('login_nama', 'password-salah-999');
  const unknownUser = await login('tidak_ada_orangnya', PASSWORD);
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownUser.status, 401);
  assert.deepEqual(await wrongPassword.json(), await unknownUser.json());
});