import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

after(() => prisma.$disconnect());

test('koneksi database selalu memakai zona waktu UTC', async () => {
  const [row] = await prisma.$queryRawUnsafe("SELECT current_setting('TimeZone') AS tz");
  assert.equal(row.tz, 'UTC');
});

test('waktu buatan database terbaca sama dengan jam aplikasi', async () => {
  const [row] = await prisma.$queryRawUnsafe('SELECT now() AS now');
  const diff = Math.abs(new Date(row.now).getTime() - Date.now());
  assert.ok(diff < 60_000, `selisih ${diff} ms`);
});

test('waktu yang ditulis aplikasi tersimpan benar di database', async () => {
  const faq = await prisma.faqArticle.create({
    data: { title: 'TESJAM cek zona waktu', category: 'Tes', content: 'Cek zona waktu', isPublished: false },
  });
  try {
    const [row] = await prisma.$queryRawUnsafe('SELECT extract(epoch FROM created_at)::float8 AS epoch FROM faq_articles WHERE id = $1::uuid', faq.id);
    const diff = Math.abs(row.epoch * 1000 - Date.now());
    assert.ok(diff < 60_000, `selisih ${diff} ms`);
  } finally {
    await prisma.faqArticle.delete({ where: { id: faq.id } });
  }
});
