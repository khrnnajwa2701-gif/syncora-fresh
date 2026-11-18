import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { settings } from '../src/config/settings.js';
import { meloReal } from '../src/integrations/melo.js';

// Tanpa database dan tanpa request sungguhan: fetch diganti tiruan.
const original = { ...settings.melo };
const realFetch = globalThis.fetch;
let calls;
let script;

const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const page = (data, next) => ({ success: true, data, meta: { pagination: { has_more: Boolean(next), next_cursor: next ?? null } } });

beforeEach(() => {
  Object.assign(settings.melo, { mode: 'sandbox', baseUrl: 'https://melo.invalid/api/v1/h2h', apiKey: 'kunci-tes', secretKey: 'rahasia-tes' });
  calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return script.shift()();
  };
});

afterEach(() => {
  Object.assign(settings.melo, original);
  globalThis.fetch = realFetch;
});

test('429 tanpa opsi tetap galat seperti sebelumnya', async () => {
  script = [() => reply(429, { message: 'terlalu cepat' })];
  await assert.rejects(() => meloReal.catalog(), /HTTP 429/);
  assert.equal(calls, 1);
});

test('429 dengan opsi: menunggu lalu mengulang halaman yang sama sampai berhasil', async () => {
  script = [
    () => reply(200, page([{ sku_code: 'A' }], 'c2')),
    () => reply(429, {}),
    () => reply(429, {}, { 'Retry-After': '1' }),
    () => reply(200, page([{ sku_code: 'B' }])),
  ];
  const progress = [];
  const started = Date.now();
  const items = await meloReal.catalog({ retryWaitMs: 1, maxRetries: 3, pageDelayMs: 1, onProgress: (p) => progress.push(p) });
  assert.deepEqual(items.map((i) => i.sku_code), ['A', 'B']);
  assert.equal(calls, 4);
  assert.deepEqual(progress, [{ page: 1, count: 1 }, { page: 2, count: 2 }]);
  assert.ok(Date.now() - started >= 1000, 'Retry-After dihormati');
});

test('429 yang tidak berhenti: menyerah setelah batas ulang', async () => {
  script = Array.from({ length: 10 }, () => () => reply(429, {}));
  await assert.rejects(() => meloReal.catalog({ retryWaitMs: 1, maxRetries: 2 }), /HTTP 429/);
  assert.equal(calls, 3);
});

test('galat selain 429 tidak diulang', async () => {
  script = [() => reply(500, {}), () => reply(200, page([]))];
  await assert.rejects(() => meloReal.catalog({ retryWaitMs: 1, maxRetries: 5 }), /HTTP 500/);
  assert.equal(calls, 1);
});
