import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { settings } from '../src/config/settings.js';
import { meloReal } from '../src/integrations/melo.js';

// Tanpa database dan tanpa request sungguhan: fetch diganti tiruan.
const original = { ...settings.melo };
const realFetch = globalThis.fetch;
let calls;
let script;

const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const page = (data, next) => ({ success: true, data, meta: { pagination: { has_more: Boolean(next), next_cursor: next ?? null } } });
const drop = (code) => () => {
  const error = new TypeError('fetch failed https://melo.invalid/rahasia-url');
  error.cause = { code };
  throw error;
};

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

test('koneksi putus dan isi rusak diulang pada halaman yang sama', async () => {
  script = [
    () => reply(200, page([{ sku_code: 'A' }], 'c2')),
    drop('ECONNRESET'),
    () => reply(200, 'bukan json {'),
    () => reply(200, page([{ sku_code: 'B' }])),
  ];
  const retries = [];
  const items = await meloReal.catalog({ retryWaitMs: 1, maxRetries: 5, onRetry: (r) => retries.push(r) });
  assert.deepEqual(items.map((i) => i.sku_code), ['A', 'B']);
  assert.equal(calls, 4);
  assert.deepEqual(retries, [
    { page: 2, attempt: 1, reason: 'ECONNRESET' },
    { page: 2, attempt: 2, reason: 'isi tidak terbaca' },
  ]);
});

test('koneksi putus terus: menyerah dengan nomor halaman dan kode, tanpa membocorkan alamat atau kunci', async () => {
  script = [() => reply(200, page([{ sku_code: 'A' }], 'c2')), ...Array.from({ length: 5 }, () => drop('ECONNRESET'))];
  await assert.rejects(() => meloReal.catalog({ retryWaitMs: 1, maxRetries: 2 }), (error) => {
    assert.match(error.message, /Koneksi ke Melo gagal \(halaman 2, ECONNRESET\)/);
    assert.ok(!/melo\.invalid|kunci-tes|rahasia/.test(error.message));
    return true;
  });
  assert.equal(calls, 4);
});

test('tanpa opsi, koneksi putus langsung galat seperti sebelumnya', async () => {
  script = [drop('ETIMEDOUT'), () => reply(200, page([]))];
  await assert.rejects(() => meloReal.catalog(), /Koneksi ke Melo gagal \(halaman 1, ETIMEDOUT\)/);
  assert.equal(calls, 1);
});

test('galat 4xx selain 429 tidak diulang', async () => {
  script = [() => reply(403, {}), () => reply(200, page([]))];
  await assert.rejects(() => meloReal.catalog({ retryWaitMs: 1, maxRetries: 5 }), /HTTP 403/);
  assert.equal(calls, 1);
});
