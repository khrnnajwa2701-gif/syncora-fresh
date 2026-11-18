// Mencari produk di katalog Melo. HANYA MEMBACA: tidak membeli, tidak menyimpan apa pun, tidak menampilkan kunci.
//
// Contoh:
//   node --env-file=.env scripts/melo-catalog.js --prefix=mlid
//   node --env-file=.env scripts/melo-catalog.js diamonds --prefix=ff --limit=50
// Tambahkan --all untuk ikut menampilkan yang stok habis atau nonaktif.
import { settings } from '../src/config/settings.js';
import { meloReal } from '../src/integrations/melo.js';
import { filterCatalog, parseCatalogArgs } from './catalog-filter.js';

const args = parseCatalogArgs(process.argv.slice(2));
if (args.unknown.length > 0) {
  console.error(`Pilihan tidak dikenal: ${args.unknown.join(', ')}`);
  console.error('Cara pakai: node --env-file=.env scripts/melo-catalog.js [kata...] [--prefix=mlid] [--limit=30] [--all] [--max-pages=100]');
  process.exit(2);
}
if (settings.melo.mode === 'mock') {
  console.error('MELO_MODE masih mock, jadi tidak ada kunci Melo yang dipakai. Isi MELO_MODE=sandbox dulu.');
  process.exit(1);
}

try {
  const items = await meloReal.catalog({ maxPages: args.maxPages });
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
