// Impor produk massal dari file CSV. Dijalankan Owner di server atau laptop:
//   node --env-file=.env scripts/import-products.js produk.csv            (pratinjau saja)
//   node --env-file=.env scripts/import-products.js produk.csv --apply    (simpan)
// Tambahkan --draft supaya semua yang baru disimpan nonaktif dulu.
// Tambahkan --provider MELO kalau kolom sku berisi kode SKU Melo (bawaan: DIGIFLAZZ).
// Skrip ini tidak menghubungi provider mana pun dan tidak menyalakan pengiriman otomatis.
import { readFile } from 'node:fs/promises';
import { prisma } from '../src/config/database.js';
import { applyPlan, buildPlan, loadSnapshot } from '../src/services/productImport.service.js';
import { DEFAULT_IMPORT_PROVIDER, IMPORT_PROVIDERS, parseArgs } from './import-args.js';

const MAX_ERRORS_SHOWN = 50;

const { file, apply, draft, providerCode, unknown } = parseArgs(process.argv.slice(2));
const providerName = IMPORT_PROVIDERS[providerCode];
const customProvider = providerCode !== DEFAULT_IMPORT_PROVIDER;

function printSummary(summary) {
  console.log(`Kategori baru       : ${summary.categories}`);
  console.log(`Produk baru         : ${summary.products}`);
  console.log(`Variant baru        : ${summary.variants}`);
  console.log(`Dilewati (sudah ada): ${summary.skipped}`);
  console.log(`Baris bermasalah    : ${summary.errors}`);
}

async function main() {
  if (!file || unknown.length > 0) {
    console.error('Cara pakai: node --env-file=.env scripts/import-products.js <file.csv> [--apply] [--draft] [--provider DIGIFLAZZ|MELO]');
    process.exitCode = 2;
    return;
  }
  const text = await readFile(file, 'utf8');
  // Baris provider belum tentu ada untuk provider selain Digiflazz. Dibuat hanya saat --apply.
  if (apply && customProvider) {
    await prisma.provider.upsert({ where: { code: providerCode }, update: {}, create: { code: providerCode, name: providerName } });
  }
  const snapshot = await loadSnapshot(prisma, providerCode);
  if (customProvider && !snapshot.providerId) snapshot.providerId = 'akan-dibuat';
  const { errors, plan, summary } = buildPlan(text, snapshot);

  console.log(apply ? 'IMPOR PRODUK' : 'IMPOR PRODUK (PRATINJAU, belum ada yang disimpan)');
  if (customProvider) console.log(`Provider SKU        : ${providerName}`);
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
  console.log(
    customProvider
      ? 'Pengiriman produk baru masih MANUAL. Nyalakan otomatis per produk setelah SKU diuji di sandbox.'
      : 'Pengiriman produk baru masih MANUAL. Nyalakan otomatis per produk lewat menu Digiflazz setelah SKU diuji.',
  );
}

try {
  await main();
} catch (error) {
  console.error(`Impor gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
