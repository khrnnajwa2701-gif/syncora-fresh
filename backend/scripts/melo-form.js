// Menampilkan isian formulir (ID, zone/server, dll.) yang diminta Melo untuk SKU tertentu.
// HANYA MEMBACA: tidak membeli, tidak menyimpan apa pun, tidak menampilkan kunci.
//
// Contoh:
//   node --env-file=.env scripts/melo-form.js giggl60gc-s7 hsrh60os-s1
// Syarat: jalankan scripts/melo-catalog.js dulu (katalog tersimpan sementara di folder sementara komputer),
// karena brand_id tiap SKU dibaca dari sana.
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { settings } from '../src/config/settings.js';
import { describeForm, summarizeForms } from './form-summary.js';

const skus = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (skus.length === 0 || skus.length > 20) {
  console.error('Cara pakai: node --env-file=.env scripts/melo-form.js KODE_SKU [KODE_SKU ...] (maksimal 20)');
  process.exit(2);
}
if (settings.melo.mode === 'mock') {
  console.error('MELO_MODE masih mock, jadi tidak ada kunci Melo yang dipakai.');
  process.exit(1);
}

const CACHE_FILE = join(tmpdir(), `syncora-melo-katalog-${settings.melo.mode}.json`);
const MAX_PAGES_PER_BRAND = 5;

async function get(path) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    try {
      response = await fetch(`${settings.melo.baseUrl}${path}`, {
        signal: AbortSignal.timeout(30000),
        headers: { Accept: 'application/json', 'X-API-Key': settings.melo.apiKey, 'X-Secret-Key': settings.melo.secretKey },
      });
    } catch {
      await sleep(5000);
      continue;
    }
    if (response.status === 429) {
      const wait = Number(response.headers.get('Retry-After'));
      await sleep((Number.isFinite(wait) && wait > 0 ? Math.min(wait, 120) : 20) * 1000);
      continue;
    }
    const body = await response.json().catch(() => null);
    if (response.status !== 200 || !body?.success) throw new Error(`Melo menjawab HTTP ${response.status}`);
    return body;
  }
  throw new Error('Melo belum bisa dihubungi, coba lagi sebentar lagi');
}

try {
  let catalog;
  try {
    catalog = JSON.parse(await readFile(CACHE_FILE, 'utf8')).items;
  } catch {
    console.error('Katalog tersimpan tidak ditemukan. Jalankan dulu: node --env-file=.env scripts/melo-catalog.js pulsa');
    process.exit(1);
  }
  const brandOf = new Map();
  for (const sku of skus) {
    const item = catalog.find((entry) => entry.sku_code === sku);
    if (!item?.brand_id) console.log(`${sku} | tidak ada di katalog tersimpan`);
    else brandOf.set(sku, item.brand_id);
  }
  const brands = [...new Set(brandOf.values())];
  for (const [position, brandId] of brands.entries()) {
    if (position > 0) await sleep(4000);
    const wanted = skus.filter((sku) => brandOf.get(sku) === brandId);
    let cursor = null;
    let remaining = wanted;
    for (let page = 0; page < MAX_PAGES_PER_BRAND && remaining.length > 0; page += 1) {
      const query = new URLSearchParams({ brand_id: String(brandId), limit: '500' });
      if (cursor) query.set('cursor', cursor);
      const body = await get(`/pricelists?${query}`);
      for (const entry of summarizeForms(body, remaining)) console.log(describeForm(entry));
      const done = new Set(summarizeForms(body, remaining).map((entry) => entry.sku));
      remaining = remaining.filter((sku) => !done.has(sku));
      cursor = body.meta?.pagination?.has_more ? body.meta.pagination.next_cursor : null;
      if (!cursor) break;
      await sleep(4000);
    }
    for (const sku of remaining) console.log(`${sku} | tidak ditemukan di halaman katalog brand ${brandId}`);
  }
} catch (error) {
  console.error(`Gagal: ${error.message}`);
  process.exit(1);
}
