import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('health check menjawab ok', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
});

test('alamat tidak dikenal menjawab 404', async () => {
  const response = await fetch(`${baseUrl}/api/tidak-ada`);
  assert.equal(response.status, 404);
});

test('JSON rusak menjawab 400 tanpa detail server', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{rusak',
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.deepEqual(body, { message: 'Format data tidak valid' });
});

test('header keamanan aktif', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.ok(response.headers.get('content-security-policy'));
});

test('dokumentasi OpenAPI tersedia saat pengembangan', async () => {
  const response = await fetch(`${baseUrl}/api/openapi.json`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.openapi, '3.0.3');
  assert.ok(body.paths['/orders'].post);
});

function loadSettingsWith(overrides) {
  return spawnSync(process.execPath, ['-e', "import('./src/config/settings.js').then(() => console.log('ok'))"], {
    encoding: 'utf8',
    env: { ...process.env, DIGIFLAZZ_USERNAME: 'tes', DIGIFLAZZ_API_KEY: 'tes', NPAY_LICENSE_KEY: 'tes', NPAY_QRIS_ID: 'tes', ...overrides },
  });
}

test('kombinasi mode pembayaran dan pengiriman yang berbahaya ditolak', () => {
  const dangerous = [
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'testing' },
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'mock' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'live' },
    { NODE_ENV: 'production', NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'mock' },
    { NODE_ENV: 'production', NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'live', EMAIL_MODE: 'mock' },
    { EMAIL_MODE: 'live', RESEND_API_KEY: '' },
  ];
  for (const overrides of dangerous) {
    assert.notEqual(loadSettingsWith(overrides).status, 0, JSON.stringify(overrides));
  }
  for (const overrides of [
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'mock' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'testing' },
    { NODE_ENV: 'production', NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'live', EMAIL_MODE: 'live', RESEND_API_KEY: 'bukan-key-asli' },
  ]) {
    assert.equal(loadSettingsWith(overrides).status, 0, JSON.stringify(overrides));
  }
});
