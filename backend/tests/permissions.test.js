import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const backendDir = new URL('../', import.meta.url);
const readText = (relativePath) => readFileSync(new URL(relativePath, backendDir), 'utf8');

// Izin yang sengaja terdaftar di seed tetapi belum dipakai route mana pun (dicadangkan untuk fase berikutnya).
// Kalau sebuah izin mulai dipakai route, hapus dari daftar ini. Tes di bawah akan mengingatkan.
const RESERVED = ['deposit.approve', 'payment.settings'];

function seedList(name) {
  const block = readText('prisma/seed.js').match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  assert.ok(block, `daftar ${name} tidak ditemukan di prisma/seed.js`);
  return [...block[1].matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((match) => match[1]);
}

function permissionsUsedByRoutes() {
  const used = new Set();
  for (const file of readdirSync(new URL('src/routes/', backendDir))) {
    if (!file.endsWith('.js')) continue;
    for (const call of readText(`src/routes/${file}`).matchAll(/requirePermission\(([^)]*)\)/g)) {
      for (const key of call[1].matchAll(/'([^']+)'/g)) used.add(key[1]);
    }
  }
  return used;
}

test('setiap izin di seed dipakai route, atau tercatat sebagai cadangan', () => {
  const used = permissionsUsedByRoutes();
  const unused = seedList('permissions').filter((key) => !used.has(key) && !RESERVED.includes(key));
  assert.deepEqual(unused, [], 'izin terdaftar tetapi tidak dipakai route mana pun');
});

test('izin cadangan memang ada di seed dan belum dipakai route', () => {
  const used = permissionsUsedByRoutes();
  const seeded = seedList('permissions');
  assert.deepEqual(RESERVED.filter((key) => !seeded.includes(key)), [], 'izin cadangan tidak ada di seed');
  assert.deepEqual(RESERVED.filter((key) => used.has(key)), [], 'izin cadangan sudah dipakai, hapus dari RESERVED');
});

test('route tidak memakai izin yang tidak ada di seed', () => {
  const seeded = seedList('permissions');
  const unknown = [...permissionsUsedByRoutes()].filter((key) => !seeded.includes(key));
  assert.deepEqual(unknown, [], 'izin ini dipakai route tetapi tidak ada di seed (salah ketik?)');
});

test('izin bawaan Admin semuanya ada di daftar izin seed', () => {
  const seeded = seedList('permissions');
  const unknown = seedList('adminPermissions').filter((key) => !seeded.includes(key));
  assert.deepEqual(unknown, [], 'izin bawaan Admin tidak ada di daftar izin');
});
