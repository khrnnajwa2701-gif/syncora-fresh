import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { parseArgs } from '../scripts/import-args.js';

// Memuat settings.js di proses terpisah dengan kombinasi pengaturan tertentu.
function loadSettingsWith(overrides) {
  return spawnSync(process.execPath, ['-e', "import('./src/config/settings.js').then(() => console.log('ok'))"], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DIGIFLAZZ_USERNAME: 'tes',
      DIGIFLAZZ_API_KEY: 'tes',
      NPAY_LICENSE_KEY: 'tes',
      NPAY_QRIS_ID: 'tes',
      MELO_API_KEY: 'tes',
      MELO_SECRET_KEY: 'tes',
      MELO_WEBHOOK_SECRET: 'tes',
      ...overrides,
    },
  });
}

const PRODUCTION = { NODE_ENV: 'production', EMAIL_MODE: 'live', RESEND_API_KEY: 'bukan-key-asli' };

test('kombinasi yang diizinkan: Digiflazz dimatikan, Melo yang dipakai', () => {
  for (const overrides of [
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'mock' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'sandbox' },
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'live' },
    // Toko manual: pembayaran sungguhan, tidak ada provider yang dipakai.
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'mock' },
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'sandbox' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'live' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'mock' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'live', MELO_MODE: 'live' },
    // Digiflazz off tidak butuh kunci maupun secret.
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'off', DIGIFLAZZ_USERNAME: '', DIGIFLAZZ_API_KEY: '', DIGIFLAZZ_WEBHOOK_SECRET: '' },
  ]) {
    const result = loadSettingsWith(overrides);
    assert.equal(result.status, 0, `${JSON.stringify(overrides)} ${result.stderr.slice(-300)}`);
  }
});

test('kombinasi berbahaya tetap ditolak', () => {
  for (const overrides of [
    // Melo live dengan pembayaran simulasi memicu pengiriman sungguhan.
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'live' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'mock', MELO_MODE: 'live' },
    // Pengiriman simulasi dengan pembayaran sungguhan.
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'testing', MELO_MODE: 'live' },
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'mock', MELO_MODE: 'live' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'testing', MELO_MODE: 'live' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'mock', MELO_MODE: 'live' },
    { ...PRODUCTION, NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'sandbox' },
    // Kunci hilang atau mode salah.
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'live', MELO_API_KEY: '' },
    { NPAY_MODE: 'live', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'live', MELO_WEBHOOK_SECRET: '' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'salah' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'off', MELO_MODE: 'salah' },
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'live', DIGIFLAZZ_USERNAME: '' },
    // Secret Digiflazz tetap wajib kalau Digiflazz tidak dimatikan.
    { NPAY_MODE: 'mock', DIGIFLAZZ_MODE: 'mock', DIGIFLAZZ_WEBHOOK_SECRET: '' },
  ]) {
    assert.notEqual(loadSettingsWith(overrides).status, 0, JSON.stringify(overrides));
  }
});

test('argumen impor CSV: provider bawaan Digiflazz, Melo lewat --provider', () => {
  assert.deepEqual(parseArgs(['a.csv']), { file: 'a.csv', apply: false, draft: false, providerCode: 'DIGIFLAZZ', unknown: [] });
  assert.deepEqual(parseArgs(['a.csv', '--apply', '--draft']), { file: 'a.csv', apply: true, draft: true, providerCode: 'DIGIFLAZZ', unknown: [] });
  assert.equal(parseArgs(['a.csv', '--provider', 'MELO']).providerCode, 'MELO');
  assert.equal(parseArgs(['--provider', 'melo', 'a.csv']).file, 'a.csv');
  assert.equal(parseArgs(['a.csv', '--provider=melo', '--apply']).providerCode, 'MELO');
  assert.equal(parseArgs(['a.csv', '--provider', 'MELO']).unknown.length, 0);

  for (const argv of [['a.csv', '--provider', 'ABC'], ['a.csv', '--provider'], ['a.csv', '--provider='], ['a.csv', '--lain']]) {
    assert.ok(parseArgs(argv).unknown.length > 0, argv.join(' '));
  }
  assert.equal(parseArgs(['--apply']).file, undefined);
});
