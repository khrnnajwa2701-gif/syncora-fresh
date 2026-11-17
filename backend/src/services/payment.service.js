import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { NpayError, npay } from '../integrations/npay.js';
import { AppError } from '../utils/AppError.js';
import { applyWalletEntry } from './ledger.service.js';
import { createNotification } from './notification.service.js';
import { orderEvents } from './orderEvents.js';

const GATEWAY = 'NPAY';
const STALE_PLACEHOLDER_MS = 60 * 1000;
const MAX_REJECTED_WEBHOOKS_PER_MINUTE = 30;

const publicSelect = {
  id: true,
  method: true,
  status: true,
  chargedAmount: true,
  feeAmount: true,
  expiresAt: true,
  paidAt: true,
  qrImage: true,
  gatewayReference: true,
  orderId: true,
};

function toPublicPayment({ gatewayReference, orderId, qrImage, status, ...payment }) {
  return { ...payment, status, qrImage: status === 'UNPAID' ? qrImage : null };
}

async function findOwnOrder(userId, orderId) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');
  return order;
}

export async function confirmPaid(paymentId, amount, paidAt, source) {
  const confirmed = await confirmPaidInTransaction(paymentId, amount, paidAt, source);
  if (confirmed) {
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.orderId) orderEvents.emit('paid', payment.orderId);
  }
  return confirmed;
}

async function confirmPaidInTransaction(paymentId, amount, paidAt, source) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });

    if (amount === null || amount === undefined || !payment.chargedAmount?.equals(amount)) {
      throw new AppError(409, 'Nominal pembayaran tidak cocok');
    }

    const paidTime = paidAt ?? new Date();
    const updated = await tx.payment.updateMany({
      where: { id: paymentId, status: { in: ['UNPAID', 'EXPIRED'] } },
      data: { status: 'PAID', paidAt: paidTime, qrImage: null },
    });
    if (updated.count === 0) return false;

    let action = 'payment.paid';

    if (payment.depositId) {
      const deposit = await tx.deposit.findUniqueOrThrow({ where: { id: payment.depositId } });
      await tx.deposit.update({ where: { id: deposit.id }, data: { status: 'PAID', paidAt: paidTime } });
      await createNotification(tx, deposit.userId, 'Deposit berhasil', `Deposit ${deposit.depositNumber} sudah masuk ke Saldo SYNCORA.`);
      await applyWalletEntry(tx, {
        userId: deposit.userId,
        type: 'CREDIT',
        source: 'DEPOSIT',
        amount: deposit.amount,
        depositId: deposit.id,
        idempotencyKey: `deposit:${deposit.id}`,
      });
    } else {
      const order = await tx.order.updateMany({
        where: { id: payment.orderId, orderStatus: 'PENDING', paymentStatus: 'UNPAID' },
        data: { paymentStatus: 'PAID', orderStatus: 'PAID', paidAt: paidTime },
      });
      if (order.count === 0) {
        action = 'payment.paid_needs_review';
        await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: 'PAID', paidAt: paidTime } });
      }
    }

    await tx.activityLog.create({
      data: {
        action,
        entityType: 'payment',
        entityId: paymentId,
        metadata: { source, orderId: payment.orderId, depositId: payment.depositId },
      },
    });
    return true;
  });
}

export async function syncPayment(payment) {
  if (!payment.gatewayReference) return;

  const remote = await npay.getStatus(payment.gatewayReference);
  if (remote.status === 'paid') {
    await confirmPaid(payment.id, remote.amount, remote.paidAt, 'status-check');
  } else if (remote.status === 'expired' || (payment.expiresAt && payment.expiresAt < new Date())) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'UNPAID' },
      data: { status: 'EXPIRED', qrImage: null },
    });
    if (payment.depositId) {
      await prisma.deposit.updateMany({
        where: { id: payment.depositId, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
    }
  }
}

export async function startQrisPayment(userId, orderId) {
  const order = await findOwnOrder(userId, orderId);
  if (order.paymentMethod !== 'QRIS') throw new AppError(409, 'Pesanan ini tidak memakai QRIS');
  if (order.orderStatus !== 'PENDING' || order.paymentStatus !== 'UNPAID') {
    throw new AppError(409, 'Pesanan ini tidak bisa dibayar');
  }
  if (!order.totalAmount.mod(1).isZero()) {
    throw new AppError(400, 'Nominal QRIS harus bilangan rupiah bulat');
  }

  const active = await prisma.payment.findFirst({ where: { orderId, status: 'UNPAID' } });
  if (active) {
    if (active.gatewayReference && active.expiresAt > new Date()) {
      return toPublicPayment(active);
    }
    if (active.gatewayReference) {
      await syncPayment(active);
      const current = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      if (current.paymentStatus === 'PAID') throw new AppError(409, 'Pesanan ini sudah dibayar');
    } else if (Date.now() - active.createdAt.getTime() < STALE_PLACEHOLDER_MS) {
      throw new AppError(409, 'QRIS sedang dibuat. Coba lagi sebentar.');
    } else {
      await prisma.payment.update({ where: { id: active.id }, data: { status: 'FAILED' } });
    }
  }

  let placeholder;
  try {
    placeholder = await prisma.payment.create({
      data: {
        orderId,
        method: 'QRIS',
        gateway: GATEWAY,
        amount: order.totalAmount,
        idempotencyKey: `qris:${orderId}:${randomUUID()}`,
      },
    });
  } catch (error) {
    if (error.code === 'P2002') throw new AppError(409, 'QRIS sedang dibuat. Coba lagi sebentar.');
    throw error;
  }

  try {
    const invoice = await npay.createInvoice(order.totalAmount.toNumber());
    const payment = await prisma.payment.update({
      where: { id: placeholder.id },
      data: {
        gatewayReference: invoice.reference,
        chargedAmount: invoice.chargedAmount,
        feeAmount: invoice.feeAmount,
        expiresAt: invoice.expiresAt,
        qrImage: invoice.qrImage,
      },
    });
    return toPublicPayment(payment);
  } catch (error) {
    await prisma.payment.update({ where: { id: placeholder.id }, data: { status: 'FAILED' } });
    console.error('Gagal membuat QRIS:', error.message);
    throw new AppError(503, 'Pembayaran QRIS sedang tidak tersedia. Coba lagi beberapa saat lagi.');
  }
}

export async function getOrderPayment(userId, orderId) {
  const order = await findOwnOrder(userId, orderId);
  const latest = await prisma.payment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' } });

  if (latest?.status === 'UNPAID') {
    await syncPayment(latest).catch((error) => console.error('Gagal cek status NPay:', error.message));
  }

  const [payment, current] = await Promise.all([
    prisma.payment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' }, select: publicSelect }),
    prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { orderStatus: true, paymentStatus: true, paidAt: true },
    }),
  ]);
  return { payment: payment ? toPublicPayment(payment) : null, order: current };
}

export async function reconcilePendingPayments() {
  const payments = await prisma.payment.findMany({
    where: { status: 'UNPAID', gateway: GATEWAY, gatewayReference: { not: null } },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });
  for (const payment of payments) {
    await syncPayment(payment).catch((error) => console.error('Rekonsiliasi gagal:', error.message));
  }
}

function isValidSignature(rawBody, signature) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', settings.npay.webhookSecret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

async function recordWebhook(args) {
  try {
    return await prisma.paymentWebhook.upsert(args);
  } catch (error) {
    if (error.code !== 'P2002') throw error;
    return prisma.paymentWebhook.findUniqueOrThrow({ where: args.where });
  }
}

export async function handleNpayWebhook(rawBody, signature) {
  if (!Buffer.isBuffer(rawBody) || !isValidSignature(rawBody, signature)) {
    // Batasi pencatatan agar tabel dan lencana webhook tidak dibanjiri request palsu.
    const recentRejected = await prisma.paymentWebhook.count({
      where: { gateway: GATEWAY, signatureValid: false, receivedAt: { gte: new Date(Date.now() - 60 * 1000) } },
    });
    if (recentRejected < MAX_REJECTED_WEBHOOKS_PER_MINUTE) {
      await prisma.paymentWebhook.create({
        data: {
          gateway: GATEWAY,
          eventKey: `rejected:${randomUUID()}`,
          signatureValid: false,
          payload: {},
          status: 'REJECTED',
          errorMessage: 'Signature tidak valid',
        },
      });
    }
    return false;
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Format data tidak valid');
  }
  if (event.event !== 'transaction.paid' || typeof event.id !== 'string') return true;

  const eventKey = `transaction.paid:${event.id}`;
  const payment = await prisma.payment.findFirst({
    where: { gateway: GATEWAY, gatewayReference: event.id },
  });

  const webhook = await recordWebhook({
    where: { gateway_eventKey: { gateway: GATEWAY, eventKey } },
    update: {},
    create: { gateway: GATEWAY, eventKey, signatureValid: true, payload: event, paymentId: payment?.id },
  });
  if (webhook.status === 'PROCESSED') return true;

  if (!payment) {
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: 'REJECTED', errorMessage: 'Transaksi tidak dikenal' },
    });
    return true;
  }

  try {
    await confirmPaid(payment.id, event.amount, event.paid_at ? new Date(event.paid_at) : new Date(), 'webhook');
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: 'PROCESSED', processedAt: new Date(), errorMessage: null },
    });
    return true;
  } catch (error) {
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: 'FAILED', errorMessage: error.message },
    });
    if (error instanceof AppError) return true;
    throw error;
  }
}

const adminPaymentSelect = {
  id: true,
  method: true,
  gateway: true,
  gatewayReference: true,
  amount: true,
  chargedAmount: true,
  feeAmount: true,
  status: true,
  expiresAt: true,
  paidAt: true,
  createdAt: true,
  order: { select: { orderNumber: true } },
  deposit: { select: { depositNumber: true } },
};

function toAdminPayment({ order, deposit, ...payment }) {
  return {
    ...payment,
    kind: order ? 'ORDER' : deposit ? 'DEPOSIT' : null,
    reference: order?.orderNumber ?? deposit?.depositNumber ?? null,
  };
}

export async function listAdminPayments({ page, limit, status }) {
  const where = { method: 'QRIS', ...(status ? { status } : {}) };
  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      select: adminPaymentSelect,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.payment.count({ where }),
  ]);
  return { payments: payments.map(toAdminPayment), pagination: { page, limit, total } };
}

// Hanya kolom yang dikenal dari payload gateway yang ditampilkan ke admin.
function pickWebhookPayload(payload) {
  if (!payload || typeof payload !== 'object') return {};
  const { event, id, amount, paid_at: paidAt } = payload;
  return { event, id, amount, paidAt };
}

export async function listAdminWebhooks({ page, limit, status }) {
  const where = { gateway: GATEWAY, ...(status ? { status } : {}) };
  const [webhooks, total] = await Promise.all([
    prisma.paymentWebhook.findMany({
      where,
      select: {
        id: true,
        eventKey: true,
        signatureValid: true,
        status: true,
        errorMessage: true,
        receivedAt: true,
        processedAt: true,
        payload: true,
        payment: { select: { id: true, order: { select: { orderNumber: true } }, deposit: { select: { depositNumber: true } } } },
      },
      orderBy: { receivedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.paymentWebhook.count({ where }),
  ]);
  return {
    webhooks: webhooks.map(({ payload, payment, ...webhook }) => ({
      ...webhook,
      payload: pickWebhookPayload(payload),
      paymentId: payment?.id ?? null,
      reference: payment?.order?.orderNumber ?? payment?.deposit?.depositNumber ?? null,
    })),
    pagination: { page, limit, total },
  };
}

// Menanyakan status ke NPay lalu menerapkan hasilnya, sama seperti pengecekan otomatis tiap menit.
export async function recheckPayment(id) {
  const payment = await prisma.payment.findUnique({ where: { id } });
  if (!payment || payment.gateway !== GATEWAY) throw new AppError(404, 'Pembayaran tidak ditemukan');
  if (!payment.gatewayReference) throw new AppError(409, 'Pembayaran ini belum punya referensi gateway');
  if (!['UNPAID', 'EXPIRED'].includes(payment.status)) {
    throw new AppError(409, 'Pembayaran ini sudah selesai diproses');
  }
  try {
    await syncPayment(payment);
  } catch (error) {
    if (error instanceof NpayError) {
      throw new AppError(503, 'NPay sedang tidak bisa dihubungi. Coba lagi beberapa saat lagi.');
    }
    throw error;
  }
  return toAdminPayment(await prisma.payment.findUniqueOrThrow({ where: { id }, select: adminPaymentSelect }));
}
