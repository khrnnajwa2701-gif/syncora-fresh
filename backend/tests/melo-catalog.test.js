import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { settings } from '../src/config/settings.js';
import { meloReal } from '../src/integrations/melo.js';
import { filterCatalog, parseCatalogArgs } from '../scripts/catalog-filter.js';

// Tanpa database dan tanpa request sungguhan: fetch diganti tiruan.
const original = { ...settings.melo };
const realFetch = globalThis.fetch;
let requests;
let respond;

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const page = (data, next) => ({ success: true, data, meta: { pagination: { has_more: Boolean(next), next_cursor: next ?? null } } });

beforeEach(() => {
  Object.assign(settings.melo, { mode: 'sandbox', baseUrl: 'https://melo.invalid/api/v1/h2h', apiKey: 'kunci-tes', secretKey: 'rahasia-tes' });
  requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    return respond();
  };
});

afterEach(() => {
  Object.assign(settings.melo, original);
  globalThis.fetch = realFetch;
});

const ITEMS = [
  { sku_code: 'mlid28d-s1', name: '28 Diamonds', price: 8657, status: 'active', type_name: 'Diamonds', server_name: 'Server 1' },
  { sku_code: 'mlid33d-s1', name: '33 Diamonds', price: 103174, status: 'out_of_stock', type_name: 'Diamonds' },
  { sku_code: 'ff5d-s14', name: '5 Diamonds', price: 700, status: 'active', type_name: 'Diamonds' },
  { sku_code: 'smartml-id-5', name: 'Smart 5', price: 900, status: 'active', type_name: 'Smart' },
];

test('katalog mengembalikan semua field apa adanya, dan harga lama tetap berbentuk sama', async () => {
  const pages = [page([ITEMS[0]], 'c2'), page([ITEMS[1]])];
  respond = () => reply(200, pages.shift());
  const catalog = await meloReal.catalog();
  assert.deepEqual(catalog, [ITEMS[0], ITEMS[1]]);

  const again = [page([ITEMS[0]]),];
  respond = () => reply(200, again.shift());
  assert.deepEqual(await meloReal.priceList(), [{ sku: 'mlid28d-s1', name: '28 Diamonds', price: 8657, available: true }]);
});

test('batas halaman katalog bisa dinaikkan, dan bawaan tetap 20', async () => {
  respond = () => reply(200, page([], 'lagi'));
  await assert.rejects(() => meloReal.catalog({ maxPages: 3 }), /terlalu panjang/);
  assert.equal(requests.length, 3);

  requests.length = 0;
  await assert.rejects(() => meloReal.catalog(), /terlalu panjang/);
  assert.equal(requests.length, 20);
});

test('katalog tidak membocorkan kunci saat galat', async () => {
  respond = () => reply(500, { message: 'rusak' });
  await assert.rejects(() => meloReal.catalog(), (error) => {
    assert.ok(!error.message.includes('kunci-tes') && !error.message.includes('rahasia-tes'));
    return /HTTP 500/.test(error.message);
  });
});

test('penyaring katalog: bawaan hanya yang aktif, awalan, kata, batas', () => {
  assert.equal(filterCatalog(ITEMS).total, 3);
  assert.equal(filterCatalog(ITEMS, { all: true }).total, 4);
  assert.deepEqual(filterCatalog(ITEMS, { prefix: 'mlid' }).rows.map((r) => r.sku_code), ['mlid28d-s1']);
  assert.deepEqual(filterCatalog(ITEMS, { prefix: 'mlid', all: true }).rows.length, 2);
  assert.equal(filterCatalog(ITEMS, { terms: ['diamonds', 'server 1'] }).total, 0);
  assert.equal(filterCatalog(ITEMS, { terms: ['diamonds'] }).total, 2);
  const limited = filterCatalog(ITEMS, { all: true, limit: 2 });
  assert.equal(limited.total, 4);
  assert.equal(limited.rows.length, 2);
});

test('argumen pencarian katalog', () => {
  const ok = parseCatalogArgs(['Diamonds', '--prefix=MLID', '--limit=5', '--all', '--max-pages=60']);
  assert.deepEqual(ok, { terms: ['diamonds'], prefix: 'mlid', all: true, limit: 5, maxPages: 60, unknown: [] });
  assert.equal(parseCatalogArgs([]).limit, 30);
  assert.equal(parseCatalogArgs([]).maxPages, 100);
  for (const bad of ['--limit=0', '--limit=abc', '--max-pages=5000', '--lain']) {
    assert.deepEqual(parseCatalogArgs([bad]).unknown, [bad]);
  }
});
