import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import { createGlobalRateLimit } from '../src/middleware/globalRateLimit.js';

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use('/api', createGlobalRateLimit(3));
  app.get('/api/ping', (req, res) => res.json({ ok: true }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('permintaan melewati batas per menit ditolak dengan 429', async () => {
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await fetch(`${baseUrl}/api/ping`)).status, 200);
  }
  const blocked = await fetch(`${baseUrl}/api/ping`);
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json()).message, 'Terlalu banyak permintaan. Coba lagi nanti.');
});

test('health check tidak ikut dibatasi', async () => {
  for (let i = 0; i < 6; i += 1) {
    assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
  }
});