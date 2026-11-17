import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import { createApiLimiter } from '../src/middleware/rateLimit.js';

let server;
let baseUrl;

before(async () => {
  const app = express();
  // Urutan sama seperti app.js: webhook dipasang sebelum limiter global.
  app.use('/api/webhooks', (req, res) => res.json({ ok: true }));
  app.use('/api', createApiLimiter({ limit: 3 }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/ping', (req, res) => res.json({ pong: true }));
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('batas permintaan global menolak permintaan berlebih dengan 429', async () => {
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await fetch(`${baseUrl}/api/ping`)).status, 200);
  }
  const blocked = await fetch(`${baseUrl}/api/ping`);
  assert.equal(blocked.status, 429);
  assert.deepEqual(await blocked.json(), { message: 'Terlalu banyak permintaan. Coba lagi nanti.' });
});

test('health check dan webhook tidak ikut dibatasi', async () => {
  // Pada titik ini batas sudah habis untuk IP ini (lihat tes sebelumnya).
  assert.equal((await fetch(`${baseUrl}/api/ping`)).status, 429);
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/webhooks/npay`)).status, 200);
  }
});
