import { randomBytes } from 'node:crypto';
import { settings } from '../config/settings.js';

const TIMEOUT_MS = 10000;

export class NpayError extends Error {
  constructor(message, httpStatus) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

async function callLive(path, options = {}) {
  const response = await fetch(`${settings.npay.baseUrl}${path}`, {
    ...options,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'X-License-Key': settings.npay.licenseKey,
      'X-Webhook-Secret': settings.npay.webhookSecret,
      'Content-Type': 'application/json',
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) {
    throw new NpayError(body?.error ?? 'Respons NPay tidak dikenal', response.status);
  }
  return body.data;
}

const live = {
  async createInvoice(amount) {
    const data = await callLive(`/api/app/qris/${encodeURIComponent(settings.npay.qrisId)}/invoice`, {
      method: 'POST',
      body: JSON.stringify({ amount, sumber: settings.npay.sumber }),
    });
    const { transaction, qr_image: qrImage } = data;
    if (!transaction?.id || !transaction.amount || !transaction.expires_at || !qrImage) {
      throw new NpayError('Respons pembuatan QRIS tidak lengkap');
    }
    return {
      reference: transaction.id,
      chargedAmount: transaction.amount,
      feeAmount: transaction.fee_amount ?? 0,
      expiresAt: new Date(transaction.expires_at),
      qrImage,
    };
  },

  async getStatus(reference) {
    const data = await callLive(`/api/app/transactions/${encodeURIComponent(reference)}/status`);
    return {
      status: data.status,
      amount: data.amount,
      paidAt: data.paid_at ? new Date(data.paid_at) : null,
    };
  },
};

const mockStatuses = new Map();
const mockSvg = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280"><rect width="280" height="280" fill="#fff"/><rect x="12" y="12" width="256" height="256" fill="none" stroke="#000" stroke-width="4"/><text x="140" y="130" text-anchor="middle" font-size="32" font-family="sans-serif">MOCK</text><text x="140" y="165" text-anchor="middle" font-size="16" font-family="sans-serif">Bukan QRIS sungguhan</text></svg>',
);

const mock = {
  async createInvoice(amount) {
    const reference = `mock-${randomBytes(6).toString('hex')}`;
    mockStatuses.set(reference, { status: 'pending', amount, paidAt: null });
    return {
      reference,
      chargedAmount: amount,
      feeAmount: 0,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      qrImage: `data:image/svg+xml,${mockSvg}`,
    };
  },

  async getStatus(reference) {
    return mockStatuses.get(reference) ?? { status: 'pending', amount: null, paidAt: null };
  },
};

export function setMockStatus(reference, status, amount) {
  mockStatuses.set(reference, { status, amount, paidAt: status === 'paid' ? new Date() : null });
}

export const npay = settings.npay.mode === 'live' ? live : mock;
