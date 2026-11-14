import { randomBytes, randomUUID } from 'node:crypto';
import { prisma } from '../config/database.js';
import { npay } from '../integrations/npay.js';
import { AppError } from '../utils/AppError.js';
import { applyWalletEntry } from './ledger.service.js';
import { createNotification } from './notification.service.js';
import { orderEvents } from './orderEvents.js';
import { syncPayment } from './payment.service.js';

const transactionSelect = {
  id: true,
  type: true,
  source: true,
  amount: true,
  balanceBefore: true,
  balanceAfter: true,
  orderId: true,
  depositId: true,
  refundId: true,
  createdAt: true,
};

const depositInclude = {
  payments: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, status: true, chargedAmount: true, feeAmount: true, expiresAt: true, paidAt: true, qrImage: true },
  },
};

function toDepositResponse({ idempotencyKey, payments, ...deposit }) {
  const payment = payments[0] ?? null;
  return {
    ...deposit,
    payment: payment ? { ...payment, qrImage: payment.status === 'UNPAID' ? payment.qrImage : null } : null,
  };
}

export async function getWallet(userId, { page, limit }) {
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) return { balance: '0', transactions: [], pagination: { page, limit, total: 0 } };

  const where = { walletId: wallet.id };
  const [transactions, total] = await Promise.all([
    prisma.walletTransaction.findMany({
      where,
      select: transactionSelect,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.walletTransaction.count({ where }),
  ]);
  return { balance: wallet.balance, transactions, pagination: { page, limit, total } };
}

export async function payOrderWithWallet(userId, orderId) {
  const result = await payOrderInTransaction(userId, orderId);
  orderEvents.emit('paid', orderId);
  return result;
}

async function payOrderInTransaction(userId, orderId) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');
    if (order.paymentMethod !== 'WALLET') throw new AppError(409, 'Pesanan ini tidak memakai saldo');

    const paidAt = new Date();
    const claimed = await tx.order.updateMany({
      where: { id: orderId, orderStatus: 'PENDING', paymentStatus: 'UNPAID' },
      data: { orderStatus: 'PAID', paymentStatus: 'PAID', paidAt },
    });
    if (claimed.count === 0) throw new AppError(409, 'Pesanan ini tidak bisa dibayar');

    await applyWalletEntry(tx, {
      userId,
      type: 'DEBIT',
      source: 'ORDER_PAYMENT',
      amount: order.totalAmount,
      orderId,
      idempotencyKey: `order:${orderId}:payment`,
    });
    await tx.payment.create({
      data: {
        orderId,
        method: 'WALLET',
        amount: order.totalAmount,
        status: 'PAID',
        paidAt,
        idempotencyKey: `wallet:${orderId}`,
      },
    });
    await tx.activityLog.create({
      data: { actorId: userId, action: 'payment.wallet_paid', entityType: 'order', entityId: orderId },
    });

    return { id: orderId, orderStatus: 'PAID', paymentStatus: 'PAID' };
  });
}

function createDepositNumber() {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()).replaceAll('-', '');
  return `DEP-${date}-${randomBytes(5).toString('hex').toUpperCase()}`;
}

export async function createDeposit(userId, amount, idempotencyKey) {
  const where = { userId_idempotencyKey: { userId, idempotencyKey } };
  const existing = await prisma.deposit.findUnique({ where, include: depositInclude });
  if (existing) return { deposit: toDepositResponse(existing), created: false };

  let deposit;
  let payment;
  try {
    [deposit, payment] = await prisma.$transaction(async (tx) => {
      const newDeposit = await tx.deposit.create({
        data: { depositNumber: createDepositNumber(), idempotencyKey, userId, amount },
      });
      const newPayment = await tx.payment.create({
        data: {
          depositId: newDeposit.id,
          method: 'QRIS',
          gateway: 'NPAY',
          amount,
          idempotencyKey: `deposit:${newDeposit.id}:${randomUUID()}`,
        },
      });
      return [newDeposit, newPayment];
    });
  } catch (error) {
    if (error.code === 'P2002') {
      const raced = await prisma.deposit.findUnique({ where, include: depositInclude });
      if (raced) return { deposit: toDepositResponse(raced), created: false };
    }
    throw error;
  }

  try {
    const invoice = await npay.createInvoice(amount);
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        gatewayReference: invoice.reference,
        chargedAmount: invoice.chargedAmount,
        feeAmount: invoice.feeAmount,
        expiresAt: invoice.expiresAt,
        qrImage: invoice.qrImage,
      },
    });
  } catch (error) {
    await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } }),
      prisma.deposit.update({ where: { id: deposit.id }, data: { status: 'FAILED' } }),
    ]);
    console.error('Gagal membuat QRIS deposit:', error.message);
    throw new AppError(503, 'Deposit sedang tidak tersedia. Coba lagi beberapa saat lagi.');
  }

  const full = await prisma.deposit.findUniqueOrThrow({ where: { id: deposit.id }, include: depositInclude });
  return { deposit: toDepositResponse(full), created: true };
}

export async function getOwnDeposit(userId, id) {
  const deposit = await prisma.deposit.findFirst({
    where: { id, userId },
    include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  if (!deposit) throw new AppError(404, 'Deposit tidak ditemukan');

  const payment = deposit.payments[0];
  if (payment?.status === 'UNPAID') {
    await syncPayment(payment).catch((error) => console.error('Gagal cek status deposit:', error.message));
  }
  const current = await prisma.deposit.findUniqueOrThrow({ where: { id }, include: depositInclude });
  return toDepositResponse(current);
}

export async function listOwnDeposits(userId, { page, limit }) {
  const where = { userId };
  const [deposits, total] = await Promise.all([
    prisma.deposit.findMany({
      where,
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1, select: depositInclude.payments.select } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.deposit.count({ where }),
  ]);
  return { deposits: deposits.map(toDepositResponse), pagination: { page, limit, total } };
}

export async function listAdminDeposits({ page, limit }) {
  const [deposits, total] = await Promise.all([
    prisma.deposit.findMany({
      select: {
        id: true,
        depositNumber: true,
        amount: true,
        status: true,
        paidAt: true,
        createdAt: true,
        user: { select: { username: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.deposit.count(),
  ]);
  return { deposits, pagination: { page, limit, total } };
}

export async function refundOrder(req, orderId, reason) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');

    const claimed = await tx.order.updateMany({
      where: { id: orderId, paymentStatus: 'PAID', orderStatus: { in: ['PAID', 'FAILED', 'CANCELLED'] } },
      data: { paymentStatus: 'REFUNDED', orderStatus: 'REFUNDED' },
    });
    if (claimed.count === 0) throw new AppError(409, 'Pesanan ini tidak bisa di-refund');

    const refund = await tx.refund.create({
      data: {
        orderId,
        userId: order.userId,
        amount: order.totalAmount,
        reason,
        status: 'COMPLETED',
        completedAt: new Date(),
        idempotencyKey: `refund:order:${orderId}`,
      },
    });
    await applyWalletEntry(tx, {
      userId: order.userId,
      type: 'CREDIT',
      source: 'REFUND',
      amount: order.totalAmount,
      orderId,
      refundId: refund.id,
      idempotencyKey: `refund:${refund.id}`,
    });
    await tx.payment.updateMany({ where: { orderId, status: 'PAID' }, data: { status: 'REFUNDED' } });
    await tx.activityLog.create({
      data: {
        actorId: req?.user?.id,
        action: 'order.refund',
        entityType: 'order',
        entityId: orderId,
        metadata: { refundId: refund.id },
        ipAddress: req?.ip,
      },
    });
    await createNotification(tx, order.userId, 'Dana dikembalikan', `Dana pesanan ${order.orderNumber} sudah masuk ke Saldo SYNCORA.`);
    return refund;
  });
}

export async function reconcileWallets() {
  const mismatches = await prisma.$queryRaw`
    SELECT w.id, w.user_id AS "userId", w.balance::text AS balance,
      COALESCE(SUM(CASE WHEN t.type = 'CREDIT' THEN t.amount ELSE -t.amount END), 0)::text AS ledger
    FROM wallets w
    LEFT JOIN wallet_transactions t ON t.wallet_id = w.id
    GROUP BY w.id
    HAVING w.balance <> COALESCE(SUM(CASE WHEN t.type = 'CREDIT' THEN t.amount ELSE -t.amount END), 0)`;
  return { checked: await prisma.wallet.count(), mismatches };
}



export async function listAdminRefunds({ page, limit, status }) {
  const where = status ? { status } : {};
  const [refunds, total, completed, byStatus] = await Promise.all([
    prisma.refund.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        amount: true,
        reason: true,
        status: true,
        completedAt: true,
        createdAt: true,
        order: { select: { orderNumber: true } },
        user: { select: { username: true } },
      },
    }),
    prisma.refund.count({ where }),
    prisma.refund.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.refund.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  return {
    refunds: refunds.map(({ order, user, ...refund }) => ({
      ...refund,
      orderNumber: order.orderNumber,
      username: user.username,
    })),
    summary: {
      completedCount: completed._count._all,
      completedAmount: completed._sum.amount ?? 0,
      byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
    },
    pagination: { page, limit, total },
  };
}
