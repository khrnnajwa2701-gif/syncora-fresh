// Impor produk massal dari file CSV. Dijalankan Owner di server atau laptop:
//   node --env-file=.env scripts/import-products.js produk.csv            (pratinjau saja)
//   node --env-file=.env scripts/import-products.js produk.csv --apply    (simpan)
// Tambahkan --draft supaya semua yang baru disimpan nonaktif dulu.
// Skrip ini tidak menghubungi Digiflazz dan tidak menyalakan pengiriman otomatis.
import { readFile } from 'node:fs/promises';
import { prisma } from '../src/config/database.js';
import { applyPlan, buildPlan, loadSnapshot } from '../src/services/productImport.service.js';

const MAX_ERRORS_SHOWN = 50;

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));
const apply = args.includes('--apply');
const draft = args.includes('--draft');
const unknown = args.filter((arg) => arg.startsWith('--') && !['--apply', '--draft'].includes(arg));

function printSummary(summary) {
  console.log(`Kategori baru       : ${summary.categories}`);
  console.log(`Produk baru         : ${summary.products}`);
  console.log(`Variant baru        : ${summary.variants}`);
  console.log(`Dilewati (sudah ada): ${summary.skipped}`);
  console.log(`Baris bermasalah    : ${summary.errors}`);
}

async function main() {
  if (!file || unknown.length > 0) {
    console.error('Cara pakai: node --env-file=.env scripts/import-products.js <file.csv> [--apply] [--draft]');
    process.exitCode = 2;
    return;
  }
  const text = await readFile(file, 'utf8');
  const { errors, plan, summary } = buildPlan(text, await loadSnapshot());

  console.log(apply ? 'IMPOR PRODUK' : 'IMPOR PRODUK (PRATINJAU, belum ada yang disimpan)');
  printSummary(summary);

  if (errors.length > 0) {
    console.log('');
    for (const error of errors.slice(0, MAX_ERRORS_SHOWN)) {
      console.log(error.line > 0 ? `Baris ${error.line}: ${error.message}` : error.message);
    }
    if (errors.length > MAX_ERRORS_SHOWN) console.log(`...dan ${errors.length - MAX_ERRORS_SHOWN} masalah lain`);
    console.log('\nPerbaiki file lalu jalankan lagi. Tidak ada yang disimpan.');
    process.exitCode = 1;
    return;
  }

  const nothingNew = summary.products === 0 && summary.variants === 0;
  if (nothingNew) {
    console.log('\nTidak ada yang baru untuk disimpan.');
    return;
  }
  if (!apply) {
    console.log('\nIni baru pratinjau. Kalau sudah benar, jalankan lagi dengan --apply untuk menyimpan.');
    return;
  }

  const result = await applyPlan(plan, { activate: !draft });
  console.log(`\nTersimpan: ${result.categories} kategori, ${result.products} produk, ${result.variants} variant.`);
  console.log(draft ? 'Semuanya NONAKTIF (draft). Aktifkan lewat panel admin.' : 'Semuanya AKTIF.');
  console.log('Pengiriman produk baru masih MANUAL. Nyalakan otomatis per produk lewat menu Digiflazz setelah SKU diuji.');
}

try {
  await main();
} catch (error) {
  console.error(`Impor gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
