import { randomUUID } from 'node:crypto';
import generatedPrisma from '../../generated/prisma/index.js';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { slugify } from '../utils/db.js';

const { Decimal } = generatedPrisma.Prisma;

const PROVIDER_CODE = 'DIGIFLAZZ';
const MAX_ROWS = 2000;
// Sama dengan aturan harga di product.validator.js: angka saja, maksimal 2 desimal.
const PRICE_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const SKU_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

const INPUT_FIELDS = {
  userid: { key: 'userId', label: 'User ID' },
  zoneid: { key: 'zoneId', label: 'Zone ID' },
  phone: { key: 'phone', label: 'Nomor HP' },
  destination: { key: 'destination', label: 'Tujuan' },
  vouchercode: { key: 'voucherCode', label: 'Kode Voucher' },
};

const OPTION_VALUE = /^[A-Za-z0-9_.-]{1,40}$/;

const COLUMN_ALIASES = {
  kategori: 'kategori',
  produk: 'produk',
  nominal: 'nominal',
  modal: 'modal',
  harga_modal: 'modal',
  jual: 'jual',
  harga_jual: 'jual',
  sku: 'sku',
  sku_digiflazz: 'sku',
  isian: 'isian',
};
const REQUIRED_COLUMNS = ['kategori', 'produk', 'nominal', 'modal', 'jual', 'isian'];

// Membaca CSV. Pemisah (koma atau titik koma) dikenali dari baris judul, karena Excel versi Indonesia memakai titik koma.
export function parseCsv(text) {
  const source = text.replace(/^﻿/, '');
  const delimiter = (source.split(/\r?\n/, 1)[0] ?? '').includes(';') ? ';' : ',';
  const records = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let touched = false;
  let line = 1;
  let startLine = 1;

  const endCell = () => {
    cells.push(cell);
    cell = '';
  };
  const endRecord = () => {
    endCell();
    records.push({ line: startLine, cells });
    cells = [];
    touched = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (char === '\n') line += 1;
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      quoted = true;
      touched = true;
    } else if (char === delimiter) {
      endCell();
      touched = true;
    } else if (char === '\n') {
      if (touched || cell !== '' || cells.length > 0) endRecord();
      line += 1;
      startLine = line;
    } else if (char !== '\r') {
      cell += char;
      touched = true;
    }
  }
  if (quoted) throw new Error('Ada tanda kutip yang tidak ditutup');
  if (touched || cell !== '' || cells.length > 0) endRecord();
  return { delimiter, records };
}

// Memecah teks isian pada tanda + yang berada di luar kurung siku, supaya pilihan seperti [a|b] tetap utuh.
function splitFields(text) {
  const parts = [];
  let current = '';
  let depth = 0;
  for (const char of text) {
    if (char === '[') depth += 1;
    else if (char === ']') depth = Math.max(0, depth - 1);
    if (char === '+' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

// Pilihan ditulis dipisah |, tiap pilihan "nilai" atau "nilai=tulisan yang dilihat pembeli".
function parseOptions(text) {
  const options = [];
  for (const raw of text.split('|').map((item) => item.trim()).filter(Boolean)) {
    const eq = raw.indexOf('=');
    const value = (eq === -1 ? raw : raw.slice(0, eq)).trim();
    const label = (eq === -1 ? raw : raw.slice(eq + 1)).trim();
    if (!OPTION_VALUE.test(value)) return { problem: `pilihan tidak valid: "${value}" (huruf, angka, titik, strip, garis bawah)` };
    if (!label || label.length > 50) return { problem: `tulisan pilihan "${value}" harus 1 sampai 50 karakter` };
    if (options.some((item) => item.value === value)) return { problem: `pilihan dobel: ${value}` };
    options.push({ value, label });
  }
  if (options.length < 2 || options.length > 20) return { problem: 'pilihan harus 2 sampai 20' };
  return { options };
}

// Contoh isian: userId+zoneId  atau  userId+zoneId[Asia|Europe|TW_HK_MO=TW/HK/MO] (zoneId jadi dropdown "Server").
export function parseInputFields(text) {
  if (!text) return { fields: [] };
  const fields = [];
  for (const part of splitFields(text).map((item) => item.trim()).filter(Boolean)) {
    const match = /^([^[\]]+?)(?:\[(.*)\])?$/.exec(part);
    if (!match) return { problem: `isian tidak valid: "${part}"` };
    const field = INPUT_FIELDS[match[1].trim().toLowerCase()];
    if (!field) return { problem: `isian tidak dikenal: "${match[1].trim()}" (boleh: userId, zoneId, phone, destination, voucherCode)` };
    if (fields.some((item) => item.key === field.key)) return { problem: `isian dobel: ${field.key}` };
    let options;
    if (match[2] !== undefined) {
      const parsed = parseOptions(match[2]);
      if (parsed.problem) return { problem: parsed.problem };
      options = parsed.options;
    }
    fields.push({
      key: field.key,
      label: options && field.key === 'zoneId' ? 'Server' : field.label,
      required: true,
      ...(options ? { options } : {}),
    });
  }
  return { fields };
}

function parseRow(values) {
  const problems = [];
  const { kategori, produk, nominal } = values;
  if (kategori.length < 2 || kategori.length > 100) problems.push('kategori harus 2 sampai 100 karakter');
  if (produk.length < 2 || produk.length > 150) problems.push('produk harus 2 sampai 150 karakter');
  if (nominal.length < 1 || nominal.length > 150) problems.push('nominal harus 1 sampai 150 karakter');

  const categorySlug = slugify(kategori);
  const productSlug = slugify(produk);
  if (kategori.length >= 2 && (!categorySlug || categorySlug.length > 120)) problems.push('nama kategori tidak bisa dijadikan alamat (slug)');
  if (produk.length >= 2 && (!productSlug || productSlug.length > 170)) problems.push('nama produk tidak bisa dijadikan alamat (slug)');

  let cost = null;
  let sell = null;
  const priceHint = 'angka saja, tanpa titik ribuan, maksimal 2 desimal';
  const costOk = PRICE_PATTERN.test(values.modal);
  const sellOk = PRICE_PATTERN.test(values.jual);
  if (!costOk) problems.push(`modal tidak valid (${priceHint})`);
  if (!sellOk) problems.push(`jual tidak valid (${priceHint})`);
  if (costOk && sellOk) {
    cost = new Decimal(values.modal);
    sell = new Decimal(values.jual);
    if (sell.lessThanOrEqualTo(0)) problems.push('harga jual harus lebih dari 0');
    else if (sell.lessThan(cost)) problems.push('harga jual lebih rendah dari modal');
  }

  if (values.sku && !SKU_PATTERN.test(values.sku)) problems.push('sku tidak valid (huruf, angka, strip, garis bawah)');

  const input = parseInputFields(values.isian);
  if (input.problem) problems.push(input.problem);

  return {
    problems,
    row: {
      categoryName: kategori,
      categorySlug,
      productName: produk,
      productSlug,
      variantName: nominal,
      cost,
      sell,
      sku: values.sku || null,
      inputFields: input.fields ?? [],
    },
  };
}

function summarize(plan, errors, skipped) {
  return {
    categories: plan?.categories.length ?? 0,
    products: plan?.products.length ?? 0,
    variants: plan
      ? plan.products.reduce((sum, product) => sum + product.variants.length, 0)
        + plan.extraVariants.reduce((sum, item) => sum + item.variants.length, 0)
      : 0,
    skipped,
    errors: errors.length,
  };
}

const keyOf = (fields) => fields.map((field) => field.key + (field.options ? `[${field.options.map((option) => option.value).join('|')}]` : '')).join('+');

// Menyusun rencana impor dari isi CSV dan keadaan database saat ini. Tidak menulis apa pun.
export function buildPlan(text, snapshot) {
  const errors = [];
  const fail = (line, message) => errors.push({ line, message });
  const stop = (list) => ({ errors: list, plan: null, summary: summarize(null, list, 0) });

  let parsed;
  try {
    parsed = parseCsv(text);
  } catch (error) {
    return stop([{ line: 0, message: error.message }]);
  }
  const [header, ...records] = parsed.records;
  if (!header) return stop([{ line: 1, message: 'File kosong' }]);

  const columns = header.cells.map((name) => COLUMN_ALIASES[name.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? null);
  header.cells.forEach((name, index) => {
    if (!columns[index]) fail(1, `Kolom tidak dikenal: "${name.trim()}"`);
  });
  for (const required of REQUIRED_COLUMNS) {
    if (!columns.includes(required)) fail(1, `Kolom wajib tidak ada: ${required}`);
  }
  const named = columns.filter(Boolean);
  if (new Set(named).size !== named.length) fail(1, 'Ada kolom yang muncul dua kali');
  if (records.length > MAX_ROWS) fail(1, `Maksimal ${MAX_ROWS} baris per impor`);
  if (errors.length) return stop(errors);

  const products = new Map();
  const seenSkus = new Set();
  let skipped = 0;

  for (const record of records) {
    const { line } = record;
    if (record.cells.slice(columns.length).some((cell) => cell.trim())) {
      fail(line, 'baris punya lebih banyak kolom dari judul (cek tanda pemisah di dalam nama)');
      continue;
    }
    const values = {};
    columns.forEach((column, index) => {
      if (column) values[column] = (record.cells[index] ?? '').trim();
    });

    const { problems, row } = parseRow(values);
    if (problems.length) {
      for (const problem of problems) fail(line, problem);
      continue;
    }

    let product = products.get(row.productSlug);
    if (!product) {
      const existing = snapshot.productsBySlug.get(row.productSlug) ?? null;
      if (existing) {
        const category = snapshot.categoriesBySlug.get(row.categorySlug);
        if (!category || category.id !== existing.categoryId) {
          fail(line, 'produk dengan nama ini sudah ada di kategori lain');
          continue;
        }
      }
      product = {
        line,
        slug: row.productSlug,
        name: row.productName,
        categorySlug: row.categorySlug,
        categoryName: row.categoryName,
        existing,
        inputFields: row.inputFields,
        variantKeys: new Set(),
        variants: [],
      };
      products.set(row.productSlug, product);
    } else {
      if (product.categorySlug !== row.categorySlug) {
        fail(line, 'produk yang sama muncul di dua kategori berbeda');
        continue;
      }
      if (row.inputFields.length && product.inputFields.length && keyOf(row.inputFields) !== keyOf(product.inputFields)) {
        fail(line, 'isian berbeda untuk produk yang sama');
        continue;
      }
      if (!product.inputFields.length) product.inputFields = row.inputFields;
    }

    const variantKey = row.variantName.toLowerCase();
    if (product.variantKeys.has(variantKey)) {
      fail(line, 'nominal dobel untuk produk yang sama');
      continue;
    }
    product.variantKeys.add(variantKey);

    if (product.existing?.variantNames.has(variantKey)) {
      skipped += 1;
      continue;
    }

    if (row.sku) {
      if (!snapshot.providerId) {
        fail(line, `penyedia ${snapshot.providerCode ?? PROVIDER_CODE} belum ada di database, jalankan seed`);
        continue;
      }
      if (snapshot.usedSkus.has(row.sku)) {
        fail(line, 'sku sudah dipakai variant lain');
        continue;
      }
      if (seenSkus.has(row.sku)) {
        fail(line, 'sku dobel di dalam file');
        continue;
      }
      seenSkus.add(row.sku);
    }
    product.variants.push({ name: row.variantName, cost: row.cost, sell: row.sell, sku: row.sku });
  }

  for (const product of products.values()) {
    if (!product.existing && product.variants.length > 0 && product.inputFields.length === 0) {
      fail(product.line, 'produk baru wajib mengisi kolom isian, misalnya userId+zoneId');
    }
  }

  errors.sort((a, b) => a.line - b.line);
  if (errors.length) return { errors, plan: null, summary: summarize(null, errors, skipped) };

  const newCategories = new Map();
  for (const product of products.values()) {
    if (product.variants.length > 0 && !snapshot.categoriesBySlug.has(product.categorySlug)) {
      newCategories.set(product.categorySlug, product.categoryName);
    }
  }
  const plan = {
    providerId: snapshot.providerId,
    categories: [...newCategories].map(([slug, name]) => ({ slug, name })),
    products: [...products.values()]
      .filter((product) => !product.existing && product.variants.length > 0)
      .map((product) => ({
        slug: product.slug,
        name: product.name,
        categorySlug: product.categorySlug,
        categoryId: snapshot.categoriesBySlug.get(product.categorySlug)?.id ?? null,
        inputFields: product.inputFields,
        variants: product.variants,
      })),
    extraVariants: [...products.values()]
      .filter((product) => product.existing && product.variants.length > 0)
      .map((product) => ({ productId: product.existing.id, variants: product.variants })),
  };
  return { errors, plan, summary: summarize(plan, errors, skipped) };
}

export async function loadSnapshot(db = prisma, providerCode = PROVIDER_CODE) {
  const [categories, products, skus, provider] = await Promise.all([
    db.category.findMany({ select: { id: true, slug: true } }),
    db.product.findMany({ select: { id: true, slug: true, categoryId: true, variants: { select: { name: true } } } }),
    db.providerProduct.findMany({ where: { provider: { code: providerCode } }, select: { providerSku: true } }),
    db.provider.findUnique({ where: { code: providerCode }, select: { id: true } }),
  ]);
  return {
    providerCode,
    providerId: provider?.id ?? null,
    categoriesBySlug: new Map(categories.map((category) => [category.slug, { id: category.id }])),
    productsBySlug: new Map(
      products.map((product) => [
        product.slug,
        {
          id: product.id,
          categoryId: product.categoryId,
          variantNames: new Set(product.variants.map((variant) => variant.name.trim().toLowerCase())),
        },
      ]),
    ),
    usedSkus: new Set(skus.map((item) => item.providerSku)),
  };
}

// Menyimpan rencana dalam satu transaksi: gagal di tengah berarti tidak ada yang tersimpan.
// Produk baru selalu MANUAL. Pengiriman otomatis dinyalakan terpisah, per produk, lewat menu Digiflazz.
export async function applyPlan(plan, { activate = true, db = prisma } = {}) {
  try {
    return await db.$transaction(
      async (tx) => {
        const categoryRows = plan.categories.map((category) => ({
          id: randomUUID(),
          name: category.name,
          slug: category.slug,
          isActive: activate,
        }));
        const categoryIds = new Map(categoryRows.map((category) => [category.slug, category.id]));

        const productRows = [];
        const variantRows = [];
        const skuRows = [];
        const addVariants = (productId, variants) => {
          variants.forEach((variant, index) => {
            const id = randomUUID();
            variantRows.push({
              id,
              productId,
              name: variant.name,
              costPrice: variant.cost.toFixed(2),
              sellingPrice: variant.sell.toFixed(2),
              isActive: activate,
              sortOrder: index,
            });
            if (variant.sku) skuRows.push({ providerId: plan.providerId, variantId: id, providerSku: variant.sku });
          });
        };
        for (const product of plan.products) {
          const id = randomUUID();
          productRows.push({
            id,
            categoryId: product.categoryId ?? categoryIds.get(product.categorySlug),
            name: product.name,
            slug: product.slug,
            inputFields: product.inputFields,
            isActive: activate,
          });
          addVariants(id, product.variants);
        }
        for (const item of plan.extraVariants) addVariants(item.productId, item.variants);

        if (categoryRows.length) await tx.category.createMany({ data: categoryRows });
        if (productRows.length) await tx.product.createMany({ data: productRows });
        if (variantRows.length) await tx.productVariant.createMany({ data: variantRows });
        if (skuRows.length) await tx.providerProduct.createMany({ data: skuRows });

        const result = { categories: categoryRows.length, products: productRows.length, variants: variantRows.length };
        await tx.activityLog.create({
          data: { actorId: null, action: 'product.import', entityType: 'product_import', metadata: { ...result, activate } },
        });
        return result;
      },
      { timeout: 120000, maxWait: 10000 },
    );
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError(409, 'Data berubah saat impor (slug atau SKU bentrok). Tidak ada yang tersimpan, jalankan pratinjau lagi.');
    }
    throw error;
  }
}
