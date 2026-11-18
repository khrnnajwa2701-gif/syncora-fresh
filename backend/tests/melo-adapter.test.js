import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { settings } from '../src/config/settings.js';
import {
  isValidMeloSignature,
  MELO_REJECTED,
  meloReal,
  normalizeCallback,
  normalizeTransaction,
} from '../src/integrations/melo.js';

// Tes ini tidak memakai database dan tidak pernah mengirim request sungguhan: fetch diganti tiruan.
const API_KEY = 'kunci-api-tes-aman';
const SECRET_KEY = 'kunci-rahasia-tes-aman';
const original = { ...settings.melo };
const realFetch = globalThis.fetch;
let requests;
let respond;

function reply(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  Object.assign(settings.melo, {
    mode: 'sandbox',
    baseUrl: 'https://melo.invalid/api/v1/h2h',
    apiKey: API_KEY,
    secretKey: SECRET_KEY,
  });
  requests = [];
  respond = () => reply(500, {});
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return respond(url, options);
  };
});

afterEach(() => {
  Object.assign(settings.melo, original);
  globalThis.fetch = realFetch;
});

const order = { sku: 'GAME-10', target: '123456789', zone: '1234', refId: 'ref-1', maxPrice: 10000 };
const created = (status, extra = {}) => ({ success: true, data: { id: 'x', buyer_trx_id: 'ref-1', status, price: 9500, ...extra } });

test('permintaan pesanan memakai header, alamat, dan isi yang sesuai dokumentasi', async () => {
  respond = () => reply(201, created('processing'));
  const result = await meloReal.topup(order);

  assert.equal(requests.length, 1);
  const { url, options } = requests[0];
  assert.equal(url, 'https://melo.invalid/api/v1/h2h/transaction');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['X-API-Key'], API_KEY);
  assert.equal(options.headers['X-Secret-Key'], SECRET_KEY);
  assert.equal(options.headers.Accept, 'application/json');
  assert.deepEqual(JSON.parse(options.body), {
    sku_code: 'GAME-10',
    customer_target: '123456789',
    customer_target_zone: '1234',
    buyer_trx_id: 'ref-1',
    sandbox_mode: true,
    max_price: 10000,
  });
  assert.equal(result.status, 'Pending');
});

test('mode live mengirim sandbox_mode false, zona kosong tidak dikirim', async () => {
  settings.melo.mode = 'live';
  respond = () => reply(201, created('processing'));
  await meloReal.topup({ ...order, zone: undefined });
  const body = JSON.parse(requests[0].options.body);
  assert.equal(body.sandbox_mode, false);
  assert.equal('customer_target_zone' in body, false);
});

test('status Melo dipetakan ke hasil yang sama dengan Digiflazz', () => {
  assert.equal(normalizeTransaction({ status: 'success', serial_number: 'SN1', price: 9500 }).status, 'Sukses');
  assert.equal(normalizeTransaction({ status: 'success', serial_number: 'SN1', price: 9500 }).serialNumber, 'SN1');
  assert.equal(normalizeTransaction({ status: 'success', price: 9500 }).price, 9500);
  assert.equal(normalizeTransaction({ status: 'pending' }).status, 'Pending');
  assert.equal(normalizeTransaction({ status: 'processing' }).status, 'Pending');
  const failed = normalizeTransaction({ status: 'failed', error_code: 'PROVIDER_PRICE_CHANGED', message: 'Harga berubah', price: 9500 });
  assert.equal(failed.status, 'Gagal');
  assert.equal(failed.rc, 'PROVIDER_P');
  assert.equal(failed.price, null);
  assert.equal(normalizeTransaction({ status: 'refunded' }).status, 'Gagal');
  assert.throws(() => normalizeTransaction({ status: 'aneh' }));
  assert.throws(() => normalizeTransaction(undefined));
});

test('penolakan 401, 403, dan 422 dianggap masalah pengaturan, bukan salah pembeli', async () => {
  for (const status of [401, 403, 422]) {
    respond = () => reply(status, { success: false, message: 'MAX_PRICE_TOO_LOW' });
    const result = await meloReal.topup(order);
    assert.equal(result.status, 'Gagal');
    assert.equal(result.rc, MELO_REJECTED);
  }
});

test('429, 500, dan koneksi putus belum pasti: dilempar supaya dicoba lagi', async () => {
  for (const status of [429, 500, 503]) {
    respond = () => reply(status, {});
    await assert.rejects(() => meloReal.topup(order), /Melo belum dapat memproses/);
  }
  respond = () => {
    throw new TypeError(`fetch gagal untuk https://melo.invalid dengan ${API_KEY}`);
  };
  await assert.rejects(() => meloReal.topup(order), (error) => {
    assert.equal(error.message, 'Koneksi ke Melo gagal');
    return true;
  });
});

test('respons yang bentuknya tidak dikenal tidak dianggap sukses atau gagal', async () => {
  respond = () => reply(200, { halo: 'dunia' });
  await assert.rejects(() => meloReal.topup(order), /Respons Melo tidak dikenal/);
  respond = () => reply(201, created('status-baru'));
  await assert.rejects(() => meloReal.topup(order), /Status Melo tidak dikenal/);
});

test('tujuan kosong ditolak tanpa mengirim request', async () => {
  const result = await meloReal.topup({ ...order, target: '' });
  assert.equal(result.rc, MELO_REJECTED);
  assert.equal(requests.length, 0);
});

test('kunci tidak pernah muncul di pesan error maupun hasil', async () => {
  const outputs = [];
  for (const status of [401, 422, 429, 500]) {
    respond = () => reply(status, { success: false, message: 'ditolak' });
    try {
      outputs.push(JSON.stringify(await meloReal.topup(order)));
    } catch (error) {
      outputs.push(error.message);
    }
  }
  respond = () => reply(500, {});
  await meloReal.balance().catch((error) => outputs.push(error.message));
  await meloReal.priceList().catch((error) => outputs.push(error.message));
  for (const text of outputs) {
    assert.equal(text.includes(API_KEY), false);
    assert.equal(text.includes(SECRET_KEY), false);
  }
});

test('daftar harga mengikuti halaman berikutnya sampai selesai', async () => {
  const pages = [
    { success: true, data: [{ sku_code: 'A', name: 'Satu', price: 1000, status: 'active' }], meta: { pagination: { has_more: true, next_cursor: 'c2' } } },
    { success: true, data: [{ sku_code: 'B', name: 'Dua', price: 2000, status: 'out_of_stock' }], meta: { pagination: { has_more: false, next_cursor: null } } },
  ];
  respond = () => reply(200, pages.shift());
  const items = await meloReal.priceList();

  assert.deepEqual(items, [
    { sku: 'A', name: 'Satu', price: 1000, available: true },
    { sku: 'B', name: 'Dua', price: 2000, available: false },
  ]);
  assert.equal(requests[0].url, 'https://melo.invalid/api/v1/h2h/pricelists?limit=500');
  assert.equal(requests[1].url, 'https://melo.invalid/api/v1/h2h/pricelists?limit=500&cursor=c2');
  assert.equal(requests[0].options.method, 'GET');
});

test('daftar harga yang terus berlanjut dihentikan', async () => {
  respond = () => reply(200, { success: true, data: [], meta: { pagination: { has_more: true, next_cursor: 'lagi' } } });
  await assert.rejects(() => meloReal.priceList(), /terlalu panjang/);
  assert.ok(requests.length <= 20);
});

test('saldo dibaca dari h2h_balance dan bentuk lain ditolak', async () => {
  respond = () => reply(200, { success: true, data: { h2h_balance: 123456 } });
  assert.equal(await meloReal.balance(), 123456);
  assert.equal(requests[0].url, 'https://melo.invalid/api/v1/h2h/profile/balance');
  respond = () => reply(200, { success: true, data: { h2h_balance: '123' } });
  await assert.rejects(() => meloReal.balance());
});

const SECRET = 'rahasia-webhook-tes';
const sign = (raw, secret = SECRET) => createHmac('sha256', secret).update(raw).digest('hex');

test('tanda tangan webhook: hanya HMAC-SHA256 hex dari body mentah yang diterima', () => {
  const raw = Buffer.from('{"id":"1","status":"success"}');
  const good = sign(raw);
  assert.equal(isValidMeloSignature(raw, good, SECRET), true);
  assert.equal(isValidMeloSignature(raw, good.toUpperCase(), SECRET), true);

  assert.equal(isValidMeloSignature(raw, sign(raw, 'kunci-salah'), SECRET), false);
  assert.equal(isValidMeloSignature(Buffer.from('{"id":"2"}'), good, SECRET), false);
  assert.equal(isValidMeloSignature(raw, good.slice(2), SECRET), false);
  assert.equal(isValidMeloSignature(raw, `sha256=${good}`, SECRET), false);
  assert.equal(isValidMeloSignature(raw, 'abc', SECRET), false);
  assert.equal(isValidMeloSignature(raw, '', SECRET), false);
  assert.equal(isValidMeloSignature(raw, undefined, SECRET), false);
  assert.equal(isValidMeloSignature(raw, good, undefined), false);
  assert.equal(isValidMeloSignature(raw, sign(raw, ''), ''), false);
  assert.equal(isValidMeloSignature(raw.toString(), good, SECRET), false);
});

test('callback: hasil akhir diterima, event tindakan dan simulasi yang salah diabaikan', () => {
  const base = { id: 'x', buyer_trx_id: 'ref-1', status: 'success', serial_number: 'SN-9', is_sandbox: true, price_charged: 9500 };

  const ok = normalizeCallback(base, { expectSandbox: true });
  assert.equal(ok.status, 'Sukses');
  assert.equal(ok.serialNumber, 'SN-9');
  assert.equal(ok.price, 9500);

  const failed = normalizeCallback({ ...base, status: 'failed', error_code: 'X1', message: 'Gagal kirim' }, { expectSandbox: true });
  assert.equal(failed.status, 'Gagal');
  assert.equal(failed.rc, 'X1');
  assert.equal(failed.price, null);

  assert.equal(normalizeCallback({ ...base, event: 'transaction.action_change' }, { expectSandbox: true }), null);
  assert.equal(normalizeCallback({ ...base, is_sandbox: false }, { expectSandbox: true }), null);
  assert.equal(normalizeCallback({ ...base, is_sandbox: true }, { expectSandbox: false }), null);
  assert.equal(normalizeCallback({ ...base, buyer_trx_id: 123 }, { expectSandbox: true }), null);
  assert.equal(normalizeCallback({ ...base, status: 'aneh' }, { expectSandbox: true }), null);
  assert.equal(normalizeCallback(null, { expectSandbox: true }), null);
  assert.equal(normalizeCallback([], { expectSandbox: true }), null);
});

test('kode galat panjang dipendekkan agar muat di kolom log, kode lengkap tetap di pesan', () => {
  const result = normalizeTransaction({ status: 'failed', error_code: 'PROVIDER_PRICE_CHANGED', message: 'Harga berubah' });
  assert.ok(result.rc.length <= 10);
  assert.ok(result.message.includes('PROVIDER_PRICE_CHANGED'));
  assert.equal(normalizeTransaction({ status: 'failed', error_code: 'X1' }).rc, 'X1');
  assert.ok(MELO_REJECTED.length <= 10);
});
