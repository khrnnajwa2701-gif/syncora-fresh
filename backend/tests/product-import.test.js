import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { buildPlan, parseCsv } from '../src/services/productImport.service.js';

const PREFIX = 'imp-test-';
const backendDir = fileURLToPath(new URL('../', import.meta.url));
const scriptPath = path.join(backendDir, 'scripts', 'import-products.js');
let tempDir;
let providerId;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.providerProduct.deleteMany({ where: { variant: { product: { slug: { startsWith: PREFIX } } } } });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.activityLog.deleteMany({ where: { action: 'product.import' } });
}

before(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), 'import-produk-'));
  const provider = await prisma.provider.upsert({
    where: { code: 'DIGIFLAZZ' },
    update: {},
    create: { code: 'DIGIFLAZZ', name: 'Digiflazz' },
  });
  providerId = provider.id;
  await cleanup();
});

after(async () => {
  await cleanup();
  await rm(tempDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

async function runImport(csv, ...flags) {
  const file = path.join(tempDir, `data-${Math.random().toString(36).slice(2)}.csv`);
  await writeFile(file, csv, 'utf8');
  const result = spawnSync(process.execPath, [scriptPath, file, ...flags], {
    cwd: backendDir,
    env: process.env,
    encoding: 'utf8',
  });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

const emptySnapshot = () => ({
  providerId: 'prov-1',
  categoriesBySlug: new Map(),
  productsBySlug: new Map(),
  usedSkus: new Set(),
});

const HEADER = 'kategori;produk;nominal;modal;jual;sku;isian';

test('CSV dibaca dengan titik koma, koma, tanda kutip, BOM, dan baris kosong', () => {
  const semicolon = parseCsv(`﻿${HEADER}\r\nGame;ML;86;1;2;;userId\r\n\r\n`);
  assert.equal(semicolon.delimiter, ';');
  assert.equal(semicolon.records.length, 2);
  assert.deepEqual(semicolon.records[1].cells, ['Game', 'ML', '86', '1', '2', '', 'userId']);

  const comma = parseCsv('kategori,produk\n"Game, Populer","Dia ""bilang"""\n');
  assert.equal(comma.delimiter, ',');
  assert.deepEqual(comma.records[1].cells, ['Game, Populer', 'Dia "bilang"']);

  assert.throws(() => parseCsv('a;b\n"belum ditutup;x'), /tanda kutip/);
});

test('rencana impor menghitung kategori, produk, dan variant baru', () => {
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86 Diamonds;19000;20500;sku-a;userId+zoneId',
    'Imp Test Game;Imp Test ML;172 Diamonds;38000;40500;sku-b;userId+zoneId',
    'Imp Test Game;Imp Test FF;70 Diamonds;9000;10000;;userId',
  ].join('\n');
  const { errors, plan, summary } = buildPlan(csv, emptySnapshot());
  assert.deepEqual(errors, []);
  assert.deepEqual(summary, { categories: 1, products: 2, variants: 3, skipped: 0, errors: 0 });
  assert.deepEqual(plan.products[0].inputFields.map((field) => field.key), ['userId', 'zoneId']);
  assert.equal(plan.products[0].variants[0].cost.toFixed(2), '19000.00');
});

test('baris yang salah dilaporkan dengan nomor baris, dan rencana dibatalkan', () => {
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86;19000;18000;;userId',
    'Imp Test Game;Imp Test ML;172;10.000;20000;;userId',
    'Imp Test Game;Imp Test ML;344;1;2;sku salah!;userId',
    'Imp Test Game;Imp Test ML;688;1;2;;gaib',
    'Imp Test Game;Imp Test Baru;86;1;2;;',
  ].join('\n');
  const { errors, plan } = buildPlan(csv, emptySnapshot());
  assert.equal(plan, null);
  const messages = errors.map((error) => `${error.line}:${error.message}`);
  assert.ok(messages.some((m) => m.startsWith('2:') && m.includes('lebih rendah dari modal')));
  assert.ok(messages.some((m) => m.startsWith('3:') && m.includes('modal tidak valid')));
  assert.ok(messages.some((m) => m.startsWith('4:') && m.includes('sku tidak valid')));
  assert.ok(messages.some((m) => m.startsWith('5:') && m.includes('isian tidak dikenal')));
  assert.ok(messages.some((m) => m.startsWith('6:') && m.includes('wajib mengisi kolom isian')));
});

test('judul kolom yang salah ditolak sebelum baris dibaca', () => {
  const unknown = buildPlan('kategori;produk;nominal;modal;jual;isian;harga\nA;B;C;1;2;userId;3', emptySnapshot());
  assert.ok(unknown.errors[0].message.includes('Kolom tidak dikenal'));
  const missing = buildPlan('kategori;produk\nA;B', emptySnapshot());
  assert.ok(missing.errors.some((error) => error.message.includes('Kolom wajib tidak ada: nominal')));
});

test('nominal dobel, sku dobel, dan produk di dua kategori ditolak', () => {
  const csv = [
    HEADER,
    'Imp Test A;Imp Test P;86;1;2;sku-x;userId',
    'Imp Test A;Imp Test P;86;1;2;;userId',
    'Imp Test A;Imp Test P;172;1;2;sku-x;userId',
    'Imp Test B;Imp Test P;344;1;2;;userId',
  ].join('\n');
  const messages = buildPlan(csv, emptySnapshot()).errors.map((error) => error.message);
  assert.ok(messages.includes('nominal dobel untuk produk yang sama'));
  assert.ok(messages.includes('sku dobel di dalam file'));
  assert.ok(messages.includes('produk yang sama muncul di dua kategori berbeda'));
});

test('data yang sudah ada dilewati dan tidak ditimpa', () => {
  const snapshot = emptySnapshot();
  snapshot.categoriesBySlug.set('imp-test-game', { id: 'cat-1' });
  snapshot.productsBySlug.set('imp-test-ml', { id: 'prod-1', categoryId: 'cat-1', variantNames: new Set(['86 diamonds']) });
  snapshot.usedSkus.add('sku-lama');
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86 Diamonds;1;2;;userId',
    'Imp Test Game;Imp Test ML;172 Diamonds;3;4;;userId',
  ].join('\n');
  const { errors, plan, summary } = buildPlan(csv, snapshot);
  assert.deepEqual(errors, []);
  assert.deepEqual(summary, { categories: 0, products: 0, variants: 1, skipped: 1, errors: 0 });
  assert.equal(plan.extraVariants[0].productId, 'prod-1');

  const taken = buildPlan(`${HEADER}\nImp Test Game;Imp Test FF;70;1;2;sku-lama;userId`, snapshot);
  assert.ok(taken.errors.some((error) => error.message === 'sku sudah dipakai variant lain'));

  const otherCategory = buildPlan(`${HEADER}\nKategori Lain;Imp Test ML;344;1;2;;userId`, snapshot);
  assert.ok(otherCategory.errors.some((error) => error.message.includes('sudah ada di kategori lain')));
});

test('pratinjau tidak menyimpan apa pun', async () => {
  const csv = `${HEADER}\nImp Test Game;Imp Test Pratinjau;10;1000;1500;;userId`;
  const result = await runImport(csv);
  assert.equal(result.status, 0);
  assert.match(result.out, /PRATINJAU/);
  assert.match(result.out, /Produk baru\s+: 1/);
  assert.equal(await prisma.product.count({ where: { slug: { startsWith: PREFIX } } }), 0);
  assert.equal(await prisma.category.count({ where: { slug: { startsWith: PREFIX } } }), 0);
});

test('--apply menyimpan produk aktif dan MANUAL, memetakan SKU, dan tidak menampilkan modal', async () => {
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86 Diamonds;19000;20500;imp-test-sku-1;userId+zoneId',
    'Imp Test Game;Imp Test ML;172 Diamonds;38000;40500;imp-test-sku-2;userId+zoneId',
    'Imp Test Game;Imp Test FF;70 Diamonds;9000;10000;;userId',
  ].join('\n');
  const result = await runImport(csv, '--apply');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /Tersimpan: 1 kategori, 2 produk, 3 variant/);
  for (const secret of ['19000', '38000', '9000']) assert.equal(result.out.includes(secret), false, 'modal tidak boleh dicetak');

  const category = await prisma.category.findUniqueOrThrow({ where: { slug: 'imp-test-game' } });
  assert.equal(category.isActive, true);
  const ml = await prisma.product.findUniqueOrThrow({
    where: { slug: 'imp-test-ml' },
    include: { variants: { orderBy: { sortOrder: 'asc' }, include: { providerProducts: true } } },
  });
  assert.equal(ml.fulfillmentType, 'MANUAL');
  assert.equal(ml.isActive, true);
  assert.deepEqual(ml.inputFields.map((field) => field.key), ['userId', 'zoneId']);
  assert.deepEqual(ml.variants.map((variant) => variant.name), ['86 Diamonds', '172 Diamonds']);
  assert.equal(ml.variants[0].costPrice.toString(), '19000');
  assert.equal(ml.variants[0].sellingPrice.toString(), '20500');
  assert.equal(ml.variants[0].providerProducts[0].providerSku, 'imp-test-sku-1');
  assert.equal(ml.variants[0].providerProducts[0].providerId, providerId);
  assert.equal(await prisma.providerProduct.count({ where: { providerSku: { startsWith: 'imp-test-sku' } } }), 2);

  const logged = await prisma.activityLog.findFirst({ where: { action: 'product.import' } });
  assert.deepEqual(logged.metadata, { categories: 1, products: 2, variants: 3, activate: true });
});

test('mengulang file yang sama tidak membuat apa pun lagi', async () => {
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86 Diamonds;19000;20500;imp-test-sku-1;userId+zoneId',
    'Imp Test Game;Imp Test ML;172 Diamonds;38000;40500;imp-test-sku-2;userId+zoneId',
  ].join('\n');
  const before = await prisma.productVariant.count({ where: { product: { slug: { startsWith: PREFIX } } } });
  const result = await runImport(csv, '--apply');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /Dilewati \(sudah ada\): 2/);
  assert.match(result.out, /Tidak ada yang baru/);
  assert.equal(await prisma.productVariant.count({ where: { product: { slug: { startsWith: PREFIX } } } }), before);
});

test('menambah nominal baru ke produk yang sudah ada tidak mengubah harga lama', async () => {
  const csv = [
    HEADER,
    'Imp Test Game;Imp Test ML;86 Diamonds;1;2;;userId+zoneId',
    'Imp Test Game;Imp Test ML;344 Diamonds;76000;81000;;userId+zoneId',
  ].join('\n');
  const result = await runImport(csv, '--apply');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /Variant baru\s+: 1/);
  const variants = await prisma.productVariant.findMany({ where: { product: { slug: 'imp-test-ml' } }, orderBy: { name: 'asc' } });
  assert.equal(variants.length, 3);
  const old = variants.find((variant) => variant.name === '86 Diamonds');
  assert.equal(old.sellingPrice.toString(), '20500');
});

test('file yang salah tidak menyimpan apa pun, walau ada baris yang benar', async () => {
  const csv = [
    HEADER,
    'Imp Test Baru;Imp Test Bagus;10;1000;1500;;userId',
    'Imp Test Baru;Imp Test Rugi;10;2000;1500;;userId',
  ].join('\n');
  const result = await runImport(csv, '--apply');
  assert.equal(result.status, 1);
  assert.match(result.out, /Baris 3: harga jual lebih rendah dari modal/);
  assert.equal(await prisma.product.count({ where: { slug: { in: ['imp-test-bagus', 'imp-test-rugi'] } } }), 0);
  assert.equal(await prisma.category.count({ where: { slug: 'imp-test-baru' } }), 0);
});

test('--draft menyimpan semuanya nonaktif', async () => {
  const csv = `${HEADER}\nImp Test Draft;Imp Test Produk Draft;10;1000;1500;;userId`;
  const result = await runImport(csv, '--apply', '--draft');
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /NONAKTIF/);
  const product = await prisma.product.findUniqueOrThrow({
    where: { slug: 'imp-test-produk-draft' },
    include: { category: true, variants: true },
  });
  assert.equal(product.isActive, false);
  assert.equal(product.category.isActive, false);
  assert.equal(product.variants[0].isActive, false);
  assert.equal(product.fulfillmentType, 'MANUAL');
});

test('opsi yang tidak dikenal atau tanpa file ditolak', async () => {
  const result = spawnSync(process.execPath, [scriptPath, '--apply'], { cwd: backendDir, env: process.env, encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(`${result.stdout}${result.stderr}`, /Cara pakai/);
});

test('--provider MELO memetakan SKU ke Melo, bukan Digiflazz', async () => {
  const csv = [HEADER, 'Imp Test Game;Imp Test FF;5 Diamonds;748;1000;imp-test-melo-1;userId'].join('\n');
  const preview = await runImport(csv, '--provider', 'MELO');
  assert.equal(preview.status, 0, preview.out);
  assert.ok(preview.out.includes('Melo H2H'));
  assert.equal(await prisma.providerProduct.count({ where: { providerSku: 'imp-test-melo-1' } }), 0);

  const result = await runImport(csv, '--provider=melo', '--apply');
  assert.equal(result.status, 0, result.out);
  const saved = await prisma.providerProduct.findMany({
    where: { providerSku: 'imp-test-melo-1' },
    include: { provider: true },
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].provider.code, 'MELO');
  const product = await prisma.product.findUniqueOrThrow({ where: { slug: 'imp-test-ff' } });
  assert.equal(product.fulfillmentType, 'MANUAL');
  assert.equal(result.out.includes('748'), false);
});

test('SKU yang sama boleh ada di dua provider berbeda, tidak di provider yang sama', async () => {
  const digi = [HEADER, 'Imp Test Game;Imp Test Dua;Paket A;100;150;imp-test-sama;userId'].join('\n');
  const melo = [HEADER, 'Imp Test Game;Imp Test Tiga;Paket B;100;150;imp-test-sama;userId'].join('\n');
  assert.equal((await runImport(digi, '--apply')).status, 0);
  assert.equal((await runImport(melo, '--provider', 'MELO', '--apply')).status, 0);
  assert.equal(await prisma.providerProduct.count({ where: { providerSku: 'imp-test-sama' } }), 2);

  const again = [HEADER, 'Imp Test Game;Imp Test Empat;Paket C;100;150;imp-test-sama;userId'].join('\n');
  const rejected = await runImport(again, '--provider', 'MELO', '--apply');
  assert.equal(rejected.status, 1);
  assert.ok(rejected.out.includes('sku sudah dipakai'));
});

test('provider yang tidak dikenal ditolak', async () => {
  const csv = [HEADER, 'Imp Test Game;Imp Test Lima;Paket D;100;150;;userId'].join('\n');
  for (const flags of [['--provider', 'ABC'], ['--provider'], ['--provider=']]) {
    const result = await runImport(csv, ...flags, '--apply');
    assert.equal(result.status, 2, flags.join(' '));
  }
  assert.equal(await prisma.product.count({ where: { slug: 'imp-test-lima' } }), 0);
});
