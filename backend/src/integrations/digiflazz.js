import { createHash, randomBytes } from 'node:crypto';
import { settings } from '../config/settings.js';

const TIMEOUT_MS = 30000;

function sign(suffix) {
  const { username, apiKey } = settings.digiflazz;
  return createHash('md5').update(`${username}${apiKey}${suffix}`).digest('hex');
}

async function post(path, payload) {
  const response = await fetch(`${settings.digiflazz.baseUrl}${path}`, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null);
  if (!body?.data) {
    throw new Error(`Respons Digiflazz tidak dikenal (HTTP ${response.status})`);
  }
  return body.data;
}

const real = {
  async topup({ sku, customerNo, refId, maxPrice }) {
    const data = await post('/v1/transaction', {
      username: settings.digiflazz.username,
      buyer_sku_code: sku,
      customer_no: customerNo,
      ref_id: refId,
      sign: sign(refId),
      max_price: maxPrice,
      ...(settings.digiflazz.mode === 'testing' ? { testing: true } : {}),
    });
    return {
      status: data.status,
      rc: data.rc,
      message: data.message,
      serialNumber: data.sn || null,
      price: data.price ?? null,
    };
  },

  async priceList() {
    const data = await post('/v1/price-list', {
      cmd: 'prepaid',
      username: settings.digiflazz.username,
      sign: sign('pricelist'),
    });
    if (!Array.isArray(data)) throw new Error(data.message ?? 'Daftar harga tidak tersedia');
    return data.map((item) => ({
      sku: item.buyer_sku_code,
      name: item.product_name,
      price: item.price,
      available: Boolean(item.buyer_product_status && item.seller_product_status),
    }));
  },

  async balance() {
    const data = await post('/v1/cek-saldo', {
      cmd: 'deposit',
      username: settings.digiflazz.username,
      sign: sign('depo'),
    });
    if (typeof data.deposit !== 'number') throw new Error(data.message ?? 'Saldo tidak tersedia');
    return data.deposit;
  },
};

const mockState = { calls: [], overrides: new Map(), failNetwork: false, balance: 500000 };

const mockResults = {
  '087800001230': { status: 'Sukses', rc: '00', message: 'Transaksi Sukses', serialNumber: 'MOCK-SN-123' },
  '087800001232': { status: 'Gagal', rc: '02', message: 'Transaksi Gagal', serialNumber: null },
  '087800001233': { status: 'Pending', rc: '03', message: 'Transaksi Pending', serialNumber: null },
  '087800001234': { status: 'Pending', rc: '03', message: 'Transaksi Pending', serialNumber: null },
};

const mock = {
  async topup({ sku, customerNo, refId, maxPrice }) {
    mockState.calls.push({ sku, customerNo, refId, maxPrice });
    if (mockState.failNetwork) throw new Error('Koneksi mock terputus');
    const override = mockState.overrides.get(refId);
    if (override) return { price: maxPrice, ...override };
    const result = mockResults[customerNo] ?? { status: 'Sukses', rc: '00', message: 'Transaksi Sukses', serialNumber: `MOCK-${randomBytes(4).toString('hex')}` };
    return { ...result, price: maxPrice };
  },

  async priceList() {
    return [{ sku: 'xld10', name: 'Pulsa uji xld10 (mock)', price: 10000, available: true }];
  },

  async balance() {
    if (mockState.failNetwork) throw new Error('Koneksi mock terputus');
    return mockState.balance;
  },
};

export const digiflazzMock = {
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

export const digiflazz = settings.digiflazz.mode === 'mock' ? mock : real;
