import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateDestination } from '../src/services/destination.js';
import { buildPlan, parseInputFields } from '../src/services/productImport.service.js';
import { createProductSchema } from '../src/validators/product.validator.js';

const server = {
  key: 'zoneId',
  label: 'Server',
  required: true,
  options: [
    { value: 'Asia', label: 'Asia' },
    { value: 'TW_HK_MO', label: 'TW/HK/MO' },
  ],
};
const userId = { key: 'userId', label: 'User ID', required: true };
const fields = [userId, server];

describe('validateDestination dengan pilihan', () => {
  it('menerima pilihan yang persis sama, termasuk yang memakai garis bawah', () => {
    assert.deepEqual(validateDestination(fields, { userId: '8123456', zoneId: 'TW_HK_MO' }, 'Genshin'), {
      userId: '8123456',
      zoneId: 'TW_HK_MO',
    });
  });

  it('menolak nilai di luar pilihan, juga yang beda huruf besar/kecil', () => {
    for (const zoneId of ['Europe', 'asia', 'Asia ', 'tw_hk_mo']) {
      assert.throws(() => validateDestination(fields, { userId: '1', zoneId }, 'Genshin'), /tidak valid/);
    }
  });

  it('menolak kalau pilihan wajib tidak diisi', () => {
    assert.throws(() => validateDestination(fields, { userId: '1' }, 'Genshin'), /wajib diisi/);
  });

  it('kolom biasa tanpa pilihan tetap memakai aturan lama', () => {
    const plain = [userId, { key: 'zoneId', label: 'Zone ID', required: true }];
    assert.deepEqual(validateDestination(plain, { userId: '1', zoneId: '2001' }, 'ML'), { userId: '1', zoneId: '2001' });
    assert.throws(() => validateDestination(plain, { userId: '1', zoneId: 'TW_HK_MO' }, 'ML'), /tidak valid/);
  });

  it('menolak data yang tidak dipakai produk', () => {
    assert.throws(() => validateDestination(fields, { userId: '1', zoneId: 'Asia', phone: '0812345678' }, 'Genshin'), /tidak dipakai/);
  });
});

describe('skema produk dengan pilihan', () => {
  const base = { categoryId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', name: 'Genshin Impact' };
  const parse = (inputFields) => createProductSchema.safeParse({ ...base, inputFields });

  it('menerima kolom dengan pilihan dan kolom lama tanpa pilihan', () => {
    assert.equal(parse([userId, server]).success, true);
    assert.equal(parse([userId, { key: 'zoneId', label: 'Zone ID', required: true }]).success, true);
  });

  it('menolak pilihan yang cuma satu, dobel, atau bernilai aneh', () => {
    const one = { ...server, options: [{ value: 'Asia', label: 'Asia' }] };
    const dup = { ...server, options: [{ value: 'Asia', label: 'A' }, { value: 'Asia', label: 'B' }] };
    const odd = { ...server, options: [{ value: 'Asia', label: 'A' }, { value: 'a b;c', label: 'B' }] };
    for (const field of [one, dup, odd]) assert.equal(parse([field]).success, false);
  });
});

describe('isian impor dengan pilihan', () => {
  it('membaca zoneId[...] menjadi dropdown bernama Server', () => {
    const { fields: result } = parseInputFields('userId+zoneId[Asia|Europe|TW_HK_MO=TW/HK/MO]');
    assert.equal(result.length, 2);
    assert.deepEqual(result[0], { key: 'userId', label: 'User ID', required: true });
    assert.equal(result[1].label, 'Server');
    assert.deepEqual(result[1].options, [
      { value: 'Asia', label: 'Asia' },
      { value: 'Europe', label: 'Europe' },
      { value: 'TW_HK_MO', label: 'TW/HK/MO' },
    ]);
  });

  it('isian lama tetap bekerja', () => {
    assert.deepEqual(parseInputFields('userId+zoneId').fields.map((field) => field.key), ['userId', 'zoneId']);
    assert.equal(parseInputFields('userId+zoneId').fields[1].options, undefined);
  });

  it('menolak pilihan rusak', () => {
    assert.match(parseInputFields('zoneId[Asia]').problem, /2 sampai 20/);
    assert.match(parseInputFields('zoneId[Asia|Asia]').problem, /dobel/);
    assert.match(parseInputFields('zoneId[Asia|a b]').problem, /tidak valid/);
    assert.match(parseInputFields('zoneId[Asia|Europe').problem, /tidak valid/);
  });

  it('rencana impor membawa pilihan ke produk baru', () => {
    const csv = [
      'kategori;produk;nominal;modal;jual;sku;isian',
      'Game;Genshin Impact;60 Genesis Crystals;14000;15000;giggl60-s7;userId+zoneId[Asia|Europe|America|TW_HK_MO=TW/HK/MO]',
      'Game;Genshin Impact;300 Genesis Crystals;70000;76000;giggl300-s7;userId+zoneId[Asia|Europe|America|TW_HK_MO=TW/HK/MO]',
    ].join('\n');
    const snapshot = { providerCode: 'MELO', providerId: 'p1', categoriesBySlug: new Map(), productsBySlug: new Map(), usedSkus: new Set() };
    const { errors, plan } = buildPlan(csv, snapshot);
    assert.deepEqual(errors, []);
    assert.equal(plan.products.length, 1);
    assert.equal(plan.products[0].variants.length, 2);
    assert.equal(plan.products[0].inputFields[1].options.length, 4);
  });

  it('menolak baris produk sama dengan pilihan berbeda', () => {
    const csv = [
      'kategori;produk;nominal;modal;jual;sku;isian',
      'Game;Genshin Impact;60;14000;15000;a1;userId+zoneId[Asia|Europe]',
      'Game;Genshin Impact;300;70000;76000;a2;userId+zoneId[Asia|America]',
    ].join('\n');
    const snapshot = { providerCode: 'MELO', providerId: 'p1', categoriesBySlug: new Map(), productsBySlug: new Map(), usedSkus: new Set() };
    const { errors } = buildPlan(csv, snapshot);
    assert.ok(errors.some((error) => /isian berbeda/.test(error.message)));
  });
});
