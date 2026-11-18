// Mencari produk di katalog Melo. HANYA MEMBACA: tidak membeli, tidak menyimpan apa pun, tidak menampilkan kunci.
//
// Contoh:
//   node --env-file=.env scripts/melo-catalog.js --prefix=mlid
//   node --env-file=.env scripts/melo-catalog.js diamonds --prefix=ff --limit=50
// Tambahkan --all untuk ikut menampilkan yang stok habis atau nonaktif.
// Katalog yang sudah diunduh disimpan sementara (10 menit) di folder sementara komputer, supaya pencarian
// berikutnya tidak mengunduh ulang. Tambahkan --refresh untuk memaksa unduh ulang.
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { settings } from '../src/config/settings.js';
import { meloReal } from '../src/integrations/melo.js';
import { filterCatalog, parseCatalogArgs } from './catalog-filter.js';

const argv = process.argv.slice(2);
const refresh = argv.includes('--refresh');
const args = parseCatalogArgs(argv.filter((arg) => arg !== '--refresh'));
if (args.unknown.length > 0) {
  console.error(`Pilihan tidak dikenal: ${args.unknown.join(', ')}`);
  console.error('Cara pakai: node --env-file=.env scripts/melo-catalog.js [kata...] [--prefix=mlid] [--limit=30] [--all] [--refresh] [--max-pages=100]');
  process.exit(2);
}
if (settings.melo.mode === 'mock') {
  console.error('MELO_MODE masih mock, jadi tidak ada kunci Melo yang dipakai. Isi MELO_MODE=sandbox dulu.');
  process.exit(1);
}

const CACHE_FILE = join(tmpdir(), `syncora-melo-katalog-${settings.melo.mode}.json`);
const CACHE_MS = 10 * 60 * 1000;

async function readCache() {
  try {
    const saved = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
    if (Date.now() - saved.at < CACHE_MS && Array.isArray(saved.items)) return saved.items;
  } catch {
    // tidak ada cache: unduh baru
  }
  return null;
}

try {
  let items = refresh ? null : await readCache();
  if (items) {
    console.log('Memakai katalog yang baru diunduh (maksimal 10 menit lalu). Tambahkan --refresh untuk unduh ulang.');
  } else {
    console.log('Mengunduh katalog Melo, mohon tunggu (bisa 1-3 menit)...');
    items = await meloReal.catalog({
      maxPages: args.maxPages,
      pageDelayMs: 1500,
      retryWaitMs: 15000,
      maxRetries: 8,
      onRetry: ({ page, attempt, reason }) => console.log(`  halaman ${page}: ${reason}, mencoba lagi (${attempt}/8)...`),
      onProgress: ({ page, count }) => {
        if (page % 10 === 0) console.log(`  halaman ${page}, ${count} produk`);
      },
    });
    await writeFile(CACHE_FILE, JSON.stringify({ at: Date.now(), items }));
  }
  const { total, rows } = filterCatalog(items, args);
  console.log(`Katalog Melo: ${items.length} produk. Cocok: ${total}. Ditampilkan: ${rows.length}.`);
  for (const item of rows) {
    const status = item.status === 'active' ? 'aktif' : String(item.status);
    console.log([item.sku_code, `Rp${item.price}`, status, item.name, item.type_name ?? '', item.server_name ?? ''].join(' | '));
  }
  if (total > rows.length) console.log('... masih ada lagi. Persempit kata pencarian atau naikkan --limit.');
} catch (error) {
  console.error(`Gagal: ${error.message}`);
  process.exit(1);
}
