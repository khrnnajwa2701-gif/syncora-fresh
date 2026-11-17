import { randomBytes } from 'node:crypto';
import generatedPrisma from '../../generated/prisma/index.js';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { claimVoucher, releaseVoucher } from './voucher.service.js';

const { Decimal } = generatedPrisma.Prisma;

const destinationRules = {
  userId: /^[A-Za-z0-9._-]{1,40}$/,
  zoneId: /^[A-Za-z0-9]{1,20}$/,
  phone: /^\+?[0-9]{8,15}$/,
  destination: /^[A-Za-z0-9+._-]{3,40}$/,
  voucherCode: /^[A-Za-z0-9-]{3,40}$/,
};

const itemSelect = {
  id: true,
  productId: true,
  variantId: true,
  quantity: true,
  destination: true,
  productSnapshot: true,
  unitPrice: true,
  lineTotal: true,
  fulfillmentStatus: true,
  serialNumber: true,
  createdAt: true,
};

const orderSelect = {
  id: true,
  orderNumber: true,
  subtotal: true,
  discountAmount: true,
  totalAmount: true,
  paymentMethod: true,
  paymentStatus: true,
  orderStatus: true,
  paidAt: true,
  createdAt: true,
  updatedAt: true,
  items: { select: itemSelect },
};

const adminOrderSelect = {
  ...orderSelect,
  items: { select: { ...itemSelect, providerMessage: true } },
  user: { select: { id: true, username: true, email: true } },
};

function createOrderNumber() {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()).replaceAll('-', '');
  return `SYN-${date}-${randomBytes(5).toString('hex').toUpperCase()}`;
}

function validateDestination(inputFields, destination, productName) {
  const fields = Array.isArray(inputFields) ? inputFields : [];
  const allowed = new Set(fields.map((field) => field.key));
  const clean = {};

  for (const key of Object.keys(destination)) {
    if (!allowed.has(key)) throw new AppError(400, `Data ${key} tidak dipakai untuk ${productName}`);
  }
  for (const field of fields) {
    const value = destination[field.key];
    if (!value) {
      if (field.required) throw new AppError(400, `${field.label} wajib diisi untuk ${productName}`);
      continue;
    }
    if (!destinationRules[field.key]?.test(value)) throw new AppError(400, `${field.label} tidak valid`);
    clean[field.key] = value;
  }
  return clean;
}

async function buildItems(items) {
  const ids = [...new Set(items.map((item) => item.variantId))];
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: ids } },
    include: { product: { include: { category: true } } },
  });
  const byId = new Map(variants.map((variant) => [variant.id, variant]));

  return items.map(({ variantId, destination }) => {
    const variant = byId.get(variantId);
    const sellable =
      variant?.isActive &&
      variant.stockStatus === 'AVAILABLE' &&
      variant.product.isActive &&
      variant.product.category.isActive;
    if (!sellable) throw new AppError(400, 'Ada produk yang sudah tidak tersedia');

    const { product } = variant;
    return {
      productId: product.id,
      variantId: variant.id,
      quantity: 1,
      destination: validateDestination(product.inputFields, destination, product.name),
      productSnapshot: {
        productName: product.name,
        productSlug: product.slug,
        variantName: variant.name,
        categoryName: product.category.name,
        fulfillmentType: product.fulfillmentType,
      },
      unitPrice: variant.sellingPrice,
      unitCost: variant.costPrice,
      lineTotal: variant.sellingPrice,
    };
  });
}

function normalizeDestination(destination) {
  const entries = Object.entries(destination ?? {}).filter(([, value]) => value);
  return JSON.stringify(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

async function findReplay(where, request) {
  const found = await prisma.order.findUnique({
    where,
    select: { ...orderSelect, voucher: { select: { code: true } } },
  });
  if (!found) return null;

  const { voucher, ...order } = found;
  const sameVoucher = (voucher?.code ?? '').toUpperCase() === (request.voucherCode ?? '').toUpperCase();
  const sameItems =
    order.items.length === request.items.length &&
    order.items.every(
      (item, index) =>
        item.variantId === request.items[index].variantId &&
        normalizeDestination(item.destination) === normalizeDestination(request.items[index].destination),
    );
  if (order.paymentMethod !== request.paymentMethod || !sameVoucher || !sameItems) {
    throw new AppError(422, 'Idempotency-Key sudah dipakai untuk permintaan yang berbeda');
  }
  return order;
}

export async function createOrder(user, { paymentMethod, voucherCode, items }, idempotencyKey) {
  const where = { userId_idempotencyKey: { userId: user.id, idempotencyKey } };
  const request = { paymentMethod, voucherCode, items };
  const existing = await findReplay(where, request);
  if (existing) return { order: existing, created: false };

  const orderItems = await buildItems(items);
  const subtotal = orderItems.reduce((total, item) => total.plus(item.lineTotal), new Decimal(0));

  try {
    const order = await prisma.$transaction(async (tx) => {
      const voucher = voucherCode ? await claimVoucher(tx, { code: voucherCode, userId: user.id, subtotal }) : null;
      const discount = voucher?.discount ?? new Decimal(0);
      return tx.order.create({
        data: {
          orderNumber: createOrderNumber(),
          idempotencyKey,
          userId: user.id,
          subtotal,
          discountAmount: discount,
          voucherId: voucher?.voucherId,
          totalAmount: subtotal.minus(discount),
          paymentMethod,
          items: { create: orderItems },
        },
        select: orderSelect,
      });
    });
    return { order, created: true };
  } catch (error) {
    if (error.code === 'P2002') {
      const order = await findReplay(where, request);
      if (order) return { order, created: false };
    }
    throw error;
  }
}

export async function listOwnOrders(userId, { page, limit }) {
  const where = { userId };
  const [orders, total] = await Promise.all([
    prisma.order.findMany({ where, select: orderSelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.order.count({ where }),
  ]);
  return { orders, pagination: { page, limit, total } };
}

export async function getOwnOrder(userId, id) {
  const order = await prisma.order.findFirst({ where: { id, userId }, select: orderSelect });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');
  return order;
}

export async function cancelOwnOrder(userId, id) {
  const cancelled = await prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id, userId, orderStatus: 'PENDING', paymentStatus: 'UNPAID' },
      data: { orderStatus: 'CANCELLED' },
    });
    if (result.count === 0) return false;
    const order = await tx.order.findUniqueOrThrow({ where: { id }, select: { voucherId: true } });
    if (order.voucherId) await releaseVoucher(tx, order.voucherId);
    return true;
  });
  if (!cancelled) {
    await getOwnOrder(userId, id);
    throw new AppError(409, 'Pesanan ini tidak bisa dibatalkan');
  }
  return getOwnOrder(userId, id);
}

export async function listAdminOrders({ page, limit, orderStatus, paymentStatus, q }) {
  const where = {
    ...(orderStatus ? { orderStatus } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(q ? { orderNumber: { contains: q, mode: 'insensitive' } } : {}),
  };
  const [orders, total] = await Promise.all([
    prisma.order.findMany({ where, select: adminOrderSelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.order.count({ where }),
  ]);
  return { orders, pagination: { page, limit, total } };
}

export async function getAdminOrder(id) {
  const order = await prisma.order.findUnique({ where: { id }, select: adminOrderSelect });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');
  return order;
}



const ORDER_EXPIRY_MS = 24 * 60 * 60 * 1000;

export async function expireStaleOrders() {
  const stale = await prisma.order.findMany({
    where: {
      orderStatus: 'PENDING',
      paymentStatus: 'UNPAID',
      createdAt: { lt: new Date(Date.now() - ORDER_EXPIRY_MS) },
      payments: { none: { status: 'UNPAID', expiresAt: { gt: new Date() } } },
    },
    select: { id: true },
    take: 100,
  });

  for (const { id } of stale) {
    await prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id, orderStatus: 'PENDING', paymentStatus: 'UNPAID' },
        data: { orderStatus: 'CANCELLED' },
      });
      if (result.count === 0) return;
      const order = await tx.order.findUniqueOrThrow({ where: { id }, select: { voucherId: true } });
      if (order.voucherId) await releaseVoucher(tx, order.voucherId);
      await tx.activityLog.create({ data: { action: 'order.expired', entityType: 'order', entityId: id } });
    });
  }
  return stale.length;
}
