import assert from 'node:assert/strict';
import { test } from 'node:test';
import generatedPrisma from '../generated/prisma/index.js';
import { subtractAmounts } from '../src/utils/money.js';

const { Decimal } = generatedPrisma.Prisma;

test('selisih uang dihitung dengan Decimal, tanpa sisa floating point', () => {
  assert.notEqual(1000.1 - 300.2, 699.9, 'bukti: pengurangan Number biasa meleset');
  assert.equal(subtractAmounts(new Decimal('1000.10'), new Decimal('300.20')), 699.9);
  assert.equal(subtractAmounts(new Decimal('0.30'), new Decimal('0.10')), 0.2);
});

test('selisih uang menangani nilai kosong dari agregat', () => {
  assert.equal(subtractAmounts(null, null), 0);
  assert.equal(subtractAmounts(new Decimal('50.00'), null), 50);
  assert.equal(subtractAmounts(null, new Decimal('25.50')), -25.5);
});

test('rugi menghasilkan selisih negatif yang tepat', () => {
  assert.equal(subtractAmounts(new Decimal('100.10'), new Decimal('300.20')), -200.1);
});
