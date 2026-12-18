import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { digiflazz } from '../integrations/digiflazz.js';
import { isValidMeloSignature, melo, MELO_REJECTED, normalizeCallback } from '../integrations/melo.js';
import { AppError } from '../utils/AppError.js';
import { createNotification } from './notification.service.js';
import { orderEvents } from './orderEvents.js';
import { refundOrder } from './wallet.service.js';

const DEFAULT_PROVIDER = 'DIGIFLAZZ';
const RECHECK_AFTER_MS = 30 * 1000;
const STUCK_AFTER_MS = 24 * 60 * 60 * 1000;
const SYSTEM_RC = new Set(['40', '41', '42', '43', '44', '45', '47', '49', '61', '67', '69', '80', '81', '82', '88', MELO_REJECTED]);
const RETRY_RC = new Set(['85']);
const DESTINATION_ORDER = ['userId', 'zoneId', 'phone', 'destination', 'voucherCode'];

function buildCustomerNo(destination) {
  return DESTINATION_ORDER.map((key) => destination[key]).filter(Boolean).join('');
}

const MELO_TARGET_KEYS = ['userId', 'phone', 'destination', 'voucherCode'];

function buildMeloTarget(destination) {
  const target = MELO_TARGET_KEYS.map((key) => destination[key]).find(Boolean);
  return {
    target: target ? String(target) : '',
    zone: destination.zoneId ? String(destination.zoneId) : undefined,
  };
}

// Melo hanya menerima pesanan jika modenya live. Mode mock/sandbox hanya boleh dipakai
// bila pembayarannya juga bukan sungguhan, supaya uang pembeli tidak berakhir pada pengiriman simulasi.
function meloUsable() {
  if (settings.melo.mode === 'live') return true;
  return settings.npay.mode !== 'live' && !settings.isProduction;
}

const PROVIDERS = {
  DIGIFLAZZ: {
    label: 'Digiflazz',
    usable: () => settings.digiflazz.mode !== 'off',
    topup: (item, sku) =>
      digiflazz.topup({
        sku,
        customerNo: buildCustomerNo(item.destination),
        refId: item.fulfillmentReference,
        maxPrice: Math.floor(item.unitCost.toNumber()),
      }),
  },
  MELO: {
    label: 'Melo',
    usable: meloUsable,
    topup: (item, sku) =>
      melo.topup({
        sku,
        ...buildMeloTarget(item.destination),
        refId: item.fulfillmentReference,
        maxPrice: Math.floor(item.unitCost.toNumber()),
      }),
  },
};

function classify(result) {
  if (result.status === 'Sukses') return 'SUCCESS';
  if (result.status === 'Pending' || RETRY_RC.has(result.rc)) return null;
  if (SYSTEM_RC.has(result.rc)) return 'MANUAL_REQUIRED';
  // Hanya status Gagal yang resmi dari Digiflazz yang dianggap gagal. Status lain dibiarkan menunggu
  // supaya respons yang tidak dikenal tidak memicu refund padahal transaksi mungkin berhasil.
  if (result.status === 'Gagal') return 'FAILED';
  return null;
}

function writeLog(orderItemId, action, result = {}) {
  return prisma.providerLog.create({
    data: {
      orderItemId,
      action,
      // Kolom log punya batas panjang (status 30, rc 10). Nilai dari provider dipotong supaya pencatatan
      // tidak pernah gagal dan menahan pesanan di PROCESSING.
      status: typeof result.status === 'string' ? result.status.slice(0, 30) : result.status,
      rc: typeof result.rc === 'string' ? result.rc.slice(0, 10) : result.rc,
      message: result.message,
      price: typeof result.price === 'number' ? result.price : undefined,
    },
  });
}

export async function settleOrder(orderId) {
  const items = await prisma.orderItem.findMany({ where: { orderId }, select: { fulfillmentStatus: true } });
  if (items.length === 0) return;

  if (items.every((item) => item.fulfillmentStatus === 'SUCCESS')) {
    const done = await prisma.order.updateMany({ where: { id: orderId, orderStatus: 'PROCESSING' }, data: { orderStatus: 'SUCCESS' } });
    if (done.count > 0) {
      const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      await createNotification(null, order.userId, 'Pesanan berhasil', `Pesanan ${order.orderNumber} sudah terkirim.`);
    }
    return;
  }

  if (items.every((item) => item.fulfillmentStatus === 'FAILED')) {
    const failed = await prisma.order.updateMany({
      where: { id: orderId, orderStatus: 'PROCESSING' },
      data: { orderStatus: 'FAILED' },
    });
    if (failed.count > 0) {
      await refundOrder(null, orderId, 'Pengiriman produk gagal');
    }
  }
}

async function applyResult(item, result, action) {
  await writeLog(item.id, action, result);
  const next = classify(result);

  if (!next) return;

  const updated = await prisma.orderItem.updateMany({
    where: { id: item.id, fulfillmentStatus: 'PROCESSING' },
    data: {
      fulfillmentStatus: next,
      serialNumber: result.serialNumber || undefined,
      providerMessage: result.message,
    },
  });

  if (updated.count === 0) {
    const current = await prisma.orderItem.findUniqueOrThrow({ where: { id: item.id } });
    if (current.fulfillmentStatus === 'SUCCESS' && next !== 'SUCCESS') {
      await prisma.activityLog.create({
        data: {
          action: 'fulfillment.changed_after_success',
          entityType: 'order_item',
          entityId: item.id,
          metadata: { rc: result.rc },
        },
      });
    }
    return;
  }
  await settleOrder(item.orderId);
}

// Pemetaan aktif pertama yang provider-nya boleh dipakai saat ini. Hasilnya: provider dan SKU-nya.
async function findMapping(variantId) {
  const mappings = await prisma.providerProduct.findMany({
    where: { variantId, isActive: true, provider: { isActive: true } },
    include: { provider: { select: { code: true } } },
    orderBy: { id: 'asc' },
  });
  const usable = mappings.find((mapping) => PROVIDERS[mapping.provider.code]?.usable());
  return usable ? { providerCode: usable.provider.code, sku: usable.providerSku } : null;
}

// Untuk cek ulang: SKU harus dari provider yang dulu menerima pesanannya, bukan provider mana pun.
async function findSku(variantId, providerCode) {
  const mapping = await prisma.providerProduct.findFirst({
    where: { variantId, isActive: true, provider: { code: providerCode, isActive: true } },
  });
  return mapping?.providerSku ?? null;
}

async function sendItem(item, providerCode, sku, action) {
  const provider = PROVIDERS[providerCode];
  try {
    const result = await provider.topup(item, sku);
    await applyResult(item, result, action);
  } catch (error) {
    await writeLog(item.id, `${action}.error`, { message: error.message });
    console.error(`Gagal menghubungi ${provider.label}:`, error.message);
  }
}

async function processOrderItems(orderId) {
  const items = await prisma.orderItem.findMany({ where: { orderId, fulfillmentStatus: 'PENDING' } });

  for (const item of items) {
    const mapping = item.productSnapshot.fulfillmentType === 'AUTOMATIC' ? await findMapping(item.variantId) : null;

    if (!mapping) {
      await prisma.orderItem.updateMany({
        where: { id: item.id, fulfillmentStatus: 'PENDING' },
        data: { fulfillmentStatus: 'MANUAL_REQUIRED', providerMessage: 'Perlu diproses manual' },
      });
      continue;
    }

    const claimed = await prisma.orderItem.updateMany({
      where: { id: item.id, fulfillmentStatus: 'PENDING' },
      data: {
        fulfillmentStatus: 'PROCESSING',
        providerReferenceId: item.fulfillmentReference,
        providerCode: mapping.providerCode,
        processingStartedAt: new Date(),
      },
    });
    if (claimed.count === 1) {
      await sendItem(item, mapping.providerCode, mapping.sku, 'topup');
    }
  }
}

export async function fulfillOrder(orderId) {
  const count = await prisma.orderItem.count({ where: { orderId } });
  if (count === 0) return;

  const claimed = await prisma.order.updateMany({
    where: { id: orderId, orderStatus: 'PAID', paymentStatus: 'PAID' },
    data: { orderStatus: 'PROCESSING' },
  });
  if (claimed.count === 1) {
    await processOrderItems(orderId);
  }
}

export async function processFulfillmentQueue() {
  const waiting = await prisma.order.findMany({
    where: { orderStatus: 'PAID', paymentStatus: 'PAID', items: { some: {} } },
    select: { id: true },
    take: 50,
  });
  for (const order of waiting) {
    await fulfillOrder(order.id);
  }

  const interrupted = await prisma.order.findMany({
    where: { orderStatus: 'PROCESSING', items: { some: { fulfillmentStatus: 'PENDING' } } },
    select: { id: true },
    take: 50,
  });
  for (const order of interrupted) {
    await processOrderItems(order.id);
  }

  const stuckBefore = new Date(Date.now() - STUCK_AFTER_MS);
  await prisma.orderItem.updateMany({
    where: {
      fulfillmentStatus: 'PROCESSING',
      // Dihitung sejak mulai diproses. Baris lama tanpa waktu mulai memakai waktu dibuat.
      OR: [
        { processingStartedAt: { lt: stuckBefore } },
        { processingStartedAt: null, createdAt: { lt: stuckBefore } },
      ],
    },
    data: {
      fulfillmentStatus: 'MANUAL_REQUIRED',
      providerMessage: 'Pending lebih dari 24 jam, cek status di provider sebelum memutuskan',
    },
  });

  const pending = await prisma.orderItem.findMany({
    where: {
      fulfillmentStatus: 'PROCESSING',
      updatedAt: { lt: new Date(Date.now() - RECHECK_AFTER_MS) },
    },
    take: 50,
  });
  for (const item of pending) {
    // Baris lama (sebelum ada kolom provider_code) semuanya dikirim lewat Digiflazz.
    const providerCode = item.providerCode ?? DEFAULT_PROVIDER;
    if (!PROVIDERS[providerCode]) continue;
    const sku = await findSku(item.variantId, providerCode);
    if (sku) await sendItem(item, providerCode, sku, 'recheck');
  }
}

function isValidSignature(rawBody, signature) {
  // Digiflazz dimatikan (DIGIFLAZZ_MODE=off) atau secret kosong: tidak ada tanda tangan yang sah.
  if (!settings.digiflazz.webhookSecret) return false;
  if (typeof signature !== 'string' || !/^sha1=[a-f0-9]{40}$/i.test(signature)) return false;
  const expected = createHmac('sha1', settings.digiflazz.webhookSecret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(5), 'hex'));
}

export async function handleDigiflazzWebhook(rawBody, signature, userAgent) {
  if (!Buffer.isBuffer(rawBody) || !isValidSignature(rawBody, signature)) return false;
  if (userAgent !== 'Digiflazz-Hookshot') return true;

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Format data tidak valid');
  }

  const data = payload.data;
  if (typeof data?.ref_id !== 'string') return true;

  const item = await prisma.orderItem.findUnique({ where: { fulfillmentReference: data.ref_id } });
  if (!item) return true;

  await applyResult(
    item,
    { status: data.status, rc: data.rc, message: data.message, serialNumber: data.sn, price: data.price },
    'webhook',
  );
  return true;
}

export async function handleMeloWebhook(rawBody, signature) {
  if (!isValidMeloSignature(rawBody, signature, settings.melo.webhookSecret)) return false;

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Format data tidak valid');
  }

  const result = normalizeCallback(payload, { expectSandbox: settings.melo.mode !== 'live' });
  if (!result) return true;

  const item = await prisma.orderItem.findUnique({ where: { fulfillmentReference: payload.buyer_trx_id } });
  if (!item || item.providerCode !== 'MELO') return true;

  await applyResult(item, result, 'webhook');
  return true;
}

export async function resolveManualItem(req, orderId, itemId, { status, serialNumber }) {
  const updated = await prisma.orderItem.updateMany({
    where: { id: itemId, orderId, fulfillmentStatus: 'MANUAL_REQUIRED' },
    data: { fulfillmentStatus: status, serialNumber: serialNumber || undefined },
  });
  if (updated.count === 0) throw new AppError(409, 'Barang ini tidak menunggu proses manual');

  await prisma.activityLog.create({
    data: {
      actorId: req.user.id,
      action: 'fulfillment.manual_resolve',
      entityType: 'order_item',
      entityId: itemId,
      metadata: { status },
      ipAddress: req.ip,
    },
  });
  await settleOrder(orderId);
}

orderEvents.on('paid', (orderId) => {
  fulfillOrder(orderId).catch((error) => console.error('Gagal memproses pengiriman:', error.message));
});



