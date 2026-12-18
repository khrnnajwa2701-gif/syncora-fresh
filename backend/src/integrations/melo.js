import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { settings } from '../config/settings.js';

const TIMEOUT_MS = 30000;
const MAX_PRICE_PAGES = 20;
const REJECTED_HTTP = new Set([401, 403, 422]);
const RC_MAX = 10;

// Kode ini dipakai fulfillment.service.js: ditolak Melo = masalah sistem/pengaturan, bukan salah pembeli.
// Pesanan masuk tinjauan manual, pembeli tidak di-refund otomatis.
// Maksimal 10 karakter: kolom rc di provider_logs hanya VarChar(10).
export const MELO_REJECTED = 'MELO_REJ';

// Status Melo -> bentuk hasil yang sama dengan Digiflazz, supaya fulfillment.service.js tidak perlu tahu bedanya.
const STATUS_MAP = {
  success: 'Sukses',
  failed: 'Gagal',
  refunded: 'Gagal',
  pending: 'Pending',
  processing: 'Pending',
};
const DEFAULT_MESSAGE = {
  Sukses: 'Transaksi sukses',
  Gagal: 'Transaksi gagal',
  Pending: 'Transaksi sedang diproses',
};

function toResult(data, price) {
  const status = STATUS_MAP[data?.status];
  if (!status) return null;
  const code = status === 'Gagal' && data.error_code ? String(data.error_code) : null;
  const base = typeof data.message === 'string' && data.message ? data.message.slice(0, 200) : DEFAULT_MESSAGE[status];
  return {
    status,
    // Kolom rc hanya 10 karakter. Kode lengkap tetap tersimpan di pesan.
    rc: code ? code.slice(0, RC_MAX) : null,
    message: code && code.length > RC_MAX ? `${base} (${code.slice(0, 60)})` : base,
    serialNumber: data.serial_number || null,
    // Harga hanya dicatat untuk pesanan sukses. Pada pesanan gagal angkanya bukan biaya akhir.
    price: status === 'Sukses' && typeof price === 'number' ? price : null,
  };
}

// Respons create dan cek status.
export function normalizeTransaction(data) {
  const result = toResult(data, data?.price);
  if (!result) throw new Error('Status Melo tidak dikenal');
  return result;
}

// Callback hasil akhir. Mengembalikan null untuk callback yang harus diabaikan.
export function normalizeCallback(payload, { expectSandbox }) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  // Event tindakan (mis. kode 2FA) tidak boleh menyelesaikan pesanan, mengubah saldo, atau memicu refund.
  if (payload.event !== undefined) return null;
  if (typeof payload.buyer_trx_id !== 'string' || !payload.buyer_trx_id) return null;
  // Callback simulasi tidak boleh menyelesaikan pesanan sungguhan, dan sebaliknya.
  if (Boolean(payload.is_sandbox) !== expectSandbox) return null;
  return toResult(payload, payload.price_charged);
}

// X-H2H-Signature: HMAC-SHA256 (hex) dari body mentah, kunci = Webhook Secret.
export function isValidMeloSignature(rawBody, signature, secret) {
  if (!secret || !Buffer.isBuffer(rawBody)) return false;
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

async function request(method, path, body) {
  const { baseUrl, apiKey, secretKey } = settings.melo;
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
        'X-Secret-Key': secretKey,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (cause) {
    // Pesan error asli sengaja tidak diteruskan, supaya alamat atau data permintaan tidak ikut tercatat.
    // Hanya kode pendek (misalnya ECONNRESET atau TimeoutError) yang disimpan untuk diagnosis.
    const error = new Error('Koneksi ke Melo gagal');
    error.code = String(cause?.cause?.code ?? cause?.name ?? '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    throw error;
  }
  const json = await response.json().catch(() => null);
  const retryAfter = Number(response.headers.get('Retry-After'));
  return { status: response.status, body: json, retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 120) : null };
}

function rejected(message) {
  return { status: 'Gagal', rc: MELO_REJECTED, message: message.slice(0, 200), serialNumber: null, price: null };
}

const real = {
  // Mengirim ulang permintaan yang sama dengan buyer_trx_id yang sama aman: Melo mengembalikan transaksi sebelumnya.
  async topup({ sku, target, zone, refId, maxPrice }) {
    if (!target) return rejected('Tujuan pesanan kosong');
    const { status, body } = await request('POST', '/transaction', {
      sku_code: sku,
      customer_target: target,
      ...(zone ? { customer_target_zone: zone } : {}),
      buyer_trx_id: refId,
      sandbox_mode: settings.melo.mode !== 'live',
      max_price: maxPrice,
    });

    if (status === 200 || status === 201) {
      if (!body?.success || !body.data) throw new Error(`Respons Melo tidak dikenal (HTTP ${status})`);
      return normalizeTransaction(body.data);
    }
    if (REJECTED_HTTP.has(status)) {
      const reason = typeof body?.message === 'string' && body.message ? body.message : 'Permintaan ditolak';
      return rejected(`Melo menolak permintaan (HTTP ${status}): ${reason}`);
    }
    // 429, 5xx, dan lainnya: belum pasti. Dicoba lagi dengan referensi yang sama.
    throw new Error(`Melo belum dapat memproses (HTTP ${status})`);
  },

  // Katalog lengkap apa adanya dari Melo (semua field). Batas halaman bisa dinaikkan untuk skrip baca-saja.
  // Opsi untuk skrip baca-saja: jeda antar halaman, dan menunggu lalu mengulang saat kena batas laju (429).
  // Bawaan semuanya mati, jadi perilaku untuk pemakaian lain tidak berubah.
  // Yang diulang (maksimal maxRetries kali per halaman): batas laju 429, koneksi putus,
  // dan isi yang tidak terbaca. Semuanya permintaan baca, jadi aman diulang.
  async catalogPage({ cursor = null, limit = 500 } = {}) {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set('cursor', cursor);

    const { status, body, retryAfter } =
      await request('GET', `/pricelists?${query}`);

    if (status !== 200 || !body?.success || !Array.isArray(body.data)) {
      throw new Error(`Katalog Melo gagal (HTTP ${status})`);
    }

    const pagination = body.meta?.pagination ?? {};

    return {
      items: body.data,
      nextCursor: pagination.next_cursor ?? null,
      hasMore: Boolean(pagination.has_more),
      retryAfter
    };
  },
  async catalog({ maxPages = MAX_PRICE_PAGES, pageDelayMs = 0, retryWaitMs = 0, maxRetries = 0, onProgress, onRetry } = {}) {
    const items = [];
    let cursor = null;
    for (let page = 0; page < maxPages; page += 1) {
      const query = new URLSearchParams({ limit: '500' });
      if (cursor) query.set('cursor', cursor);
      let result;
      for (let attempt = 0; ; attempt += 1) {
        let reason = null;
        try {
          result = await request('GET', `/pricelists?${query}`);
          if (result.status === 429) reason = 'HTTP 429';
          else if (result.status === 200 && !result.body) reason = 'isi tidak terbaca';
        } catch (error) {
          if (attempt >= maxRetries) {
            const detail = error.code ? `, ${error.code}` : '';
            throw new Error(`${error.message} (halaman ${page + 1}${detail})`);
          }
          reason = error.code || 'koneksi putus';
          result = null;
        }
        if (!reason || attempt >= maxRetries) break;
        onRetry?.({ page: page + 1, attempt: attempt + 1, reason });
        await sleep(result?.retryAfter ? result.retryAfter * 1000 : retryWaitMs);
      }
      const { status, body } = result;
      if (status !== 200 || !body?.success || !Array.isArray(body.data)) {
        throw new Error(`Daftar harga Melo tidak tersedia (HTTP ${status})`);
      }
      items.push(...body.data);
      onProgress?.({ page: page + 1, count: items.length });
      cursor = body.meta?.pagination?.next_cursor;
      if (!body.meta?.pagination?.has_more || !cursor) return items;
      if (pageDelayMs > 0) await sleep(pageDelayMs);
    }
    throw new Error('Daftar harga Melo terlalu panjang');
  },

  async priceList() {
    const items = await this.catalog();
    return items.map((item) => ({ sku: item.sku_code, name: item.name, price: item.price, available: item.status === 'active' }));
  },

  async balance() {
    const { status, body } = await request('GET', '/profile/balance');
    const balance = body?.data?.h2h_balance;
    if (status !== 200 || typeof balance !== 'number') throw new Error(`Saldo Melo tidak tersedia (HTTP ${status})`);
    return balance;
  },
};

const mockState = { calls: [], overrides: new Map(), failNetwork: false, balance: 500000 };

const mockResults = {
  '087800001230': { status: 'Sukses', rc: null, message: 'Transaksi sukses', serialNumber: 'MOCK-SN-123' },
  '087800001232': { status: 'Gagal', rc: null, message: 'Transaksi gagal', serialNumber: null },
  '087800001233': { status: 'Pending', rc: null, message: 'Transaksi sedang diproses', serialNumber: null },
  '087800001234': { status: 'Pending', rc: null, message: 'Transaksi sedang diproses', serialNumber: null },
};

const mock = {
  async topup({ sku, target, zone, refId, maxPrice }) {
    mockState.calls.push({ sku, target, zone, refId, maxPrice });
    if (mockState.failNetwork) throw new Error('Koneksi mock terputus');
    const override = mockState.overrides.get(refId);
    if (override) return { price: maxPrice, ...override };
    const result = mockResults[target] ?? {
      status: 'Sukses',
      rc: null,
      message: 'Transaksi sukses',
      serialNumber: `MOCK-${randomBytes(4).toString('hex')}`,
    };
    return { ...result, price: maxPrice };
  },

  async priceList() {
    return [{ sku: 'GAME-10', name: 'Game uji GAME-10 (mock)', price: 10000, available: true }];
  },

  async balance() {
    if (mockState.failNetwork) throw new Error('Koneksi mock terputus');
    return mockState.balance;
  },
};

export const meloMock = {
  calls: mockState.calls,
  setResult: (refId, result) => mockState.overrides.set(refId, result),
  setNetworkFailure: (value) => {
    mockState.failNetwork = value;
  },
  setBalance: (value) => {
    mockState.balance = value;
  },
  reset: () => {
    mockState.balance = 500000;
    mockState.calls.length = 0;
    mockState.overrides.clear();
    mockState.failNetwork = false;
  },
};

// Diekspor terpisah agar tes bisa memeriksa permintaan HTTP-nya tanpa mengirim apa pun ke Melo.
export const meloReal = real;

export const melo = settings.melo.mode === 'mock' ? mock : real;

