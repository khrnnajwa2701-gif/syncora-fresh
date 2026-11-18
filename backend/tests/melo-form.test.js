import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeForm, summarizeForms } from '../scripts/form-summary.js';

const body = {
  success: true,
  data: [
    { sku_code: 'A-1', name: 'Produk A', inquiry_form_key: 'form-a' },
    { sku_code: 'B-1', name: 'Produk B', inquiry_form_key: 'form-hilang' },
  ],
  meta: {
    inquiry_forms: {
      'form-a': {
        fields: [
          { key: 'customer_target', name: 'UID', type: 'text' },
          { key: 'customer_target_zone', name: 'Server', type: 'select', options: [{ value: 'os_asia', label: 'Asia' }] },
          { key: 'email', name: 'Email', type: 'text' },
        ],
        notice: { id: 'Isi sesuai akun.', en: 'Fill in.' },
      },
    },
  },
};

test('summarizeForms hanya mengembalikan SKU yang ada di halaman', () => {
  const found = summarizeForms(body, ['A-1', 'B-1', 'C-1']);
  assert.deepEqual(found.map((entry) => entry.sku), ['A-1', 'B-1']);
});

test('describeForm menunjukkan peran tiap field dan catatan Melo', () => {
  const [entry] = summarizeForms(body, ['A-1']);
  const text = describeForm(entry);
  assert.match(text, /1\. UID \(text\) -> kirim sebagai customer_target/);
  assert.match(text, /2\. Server \(select\) -> kirim sebagai customer_target_zone/);
  assert.match(text, /os_asia/);
  assert.match(text, /3\. Email \(text\) -> kirim sebagai additional_data\.email/);
  assert.match(text, /Catatan Melo: Isi sesuai akun\./);
});

test('describeForm jujur kalau formulir tidak ada di respons', () => {
  const entry = summarizeForms(body, ['B-1'])[0];
  assert.match(describeForm(entry), /Formulir tidak ditemukan/);
});

test('summarizeForms tahan terhadap respons kosong', () => {
  assert.deepEqual(summarizeForms(null, ['A-1']), []);
  assert.deepEqual(summarizeForms({ data: 'x' }, ['A-1']), []);
});
