import generatedPrisma from '../../generated/prisma/index.js';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

const { Decimal } = generatedPrisma.Prisma;

function maskName(username) {
  return username.length <= 2 ? `${username[0]}*` : `${username.slice(0, 2)}${'*'.repeat(username.length - 2)}`;
}

export async function createReview(userId, { orderItemId, rating, comment }) {
  const item = await prisma.orderItem.findFirst({
    where: { id: orderItemId, order: { userId } },
    include: { order: { select: { orderStatus: true } } },
  });
  if (!item) throw new AppError(404, 'Pesanan tidak ditemukan');
  if (item.fulfillmentStatus !== 'SUCCESS' || item.order.orderStatus !== 'SUCCESS') {
    throw new AppError(409, 'Review hanya untuk pesanan yang sudah berhasil');
  }
  try {
    return await prisma.review.create({
      data: { userId, productId: item.productId, orderItemId, rating, comment },
      select: { id: true, rating: true, comment: true, status: true, createdAt: true },
    });
  } catch (error) {
    if (error.code === 'P2002') throw new AppError(409, 'Pesanan ini sudah direview');
    throw error;
  }
}

export async function listOwnReviewedItems(userId) {
  const reviews = await prisma.review.findMany({ where: { userId }, select: { orderItemId: true } });
  return reviews.map((review) => review.orderItemId);
}

export async function listProductReviews(slug, { page, limit }) {
  const where = { status: 'APPROVED', product: { slug, isActive: true } };
  const [reviews, total, summary] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, rating: true, comment: true, createdAt: true, user: { select: { username: true } } },
    }),
    prisma.review.count({ where }),
    prisma.review.aggregate({ where, _avg: { rating: true } }),
  ]);
  return {
    reviews: reviews.map(({ user, ...review }) => ({ ...review, name: maskName(user.username) })),
    averageRating: summary._avg.rating,
    pagination: { page, limit, total },
  };
}

export async function listAdminReviews({ page, limit, status }) {
  const where = status ? { status } : {};
  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { username: true } },
        product: { select: { name: true } },
      },
    }),
    prisma.review.count({ where }),
  ]);
  return { reviews, pagination: { page, limit, total } };
}

export async function updateReviewStatus(id, status) {
  try {
    return await prisma.review.update({ where: { id }, data: { status } });
  } catch (error) {
    if (error.code === 'P2025') throw new AppError(404, 'Review tidak ditemukan');
    throw error;
  }
}

export async function getSalesReport({ from, to }) {
  const start = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = to ? new Date(to) : new Date();
  if (start >= end) throw new AppError(400, 'Rentang tanggal tidak valid');

  const createdAt = { gte: start, lte: end };
  const successWhere = { createdAt, orderStatus: 'SUCCESS' };
  const [statusGroups, sales, costs, deposits, refunds] = await Promise.all([
    prisma.order.groupBy({ by: ['orderStatus'], where: { createdAt }, _count: { _all: true } }),
    prisma.order.aggregate({ where: successWhere, _sum: { totalAmount: true, discountAmount: true }, _count: { _all: true } }),
    prisma.orderItem.aggregate({ where: { order: successWhere }, _sum: { unitCost: true } }),
    prisma.deposit.aggregate({ where: { createdAt, status: 'PAID' }, _sum: { amount: true } }),
    prisma.refund.aggregate({ where: { createdAt, status: 'COMPLETED' }, _sum: { amount: true } }),
  ]);

  const revenue = sales._sum.totalAmount ?? new Decimal(0);
  const cost = costs._sum.unitCost ?? new Decimal(0);
  return {
    from: start,
    to: end,
    successfulOrders: sales._count._all,
    revenue: revenue.toNumber(),
    cost: cost.toNumber(),
    grossProfit: revenue.minus(cost).toNumber(),
    discounts: sales._sum.discountAmount?.toNumber() ?? 0,
    deposits: deposits._sum.amount?.toNumber() ?? 0,
    refunds: refunds._sum.amount?.toNumber() ?? 0,
    ordersByStatus: Object.fromEntries(statusGroups.map((group) => [group.orderStatus, group._count._all])),
  };
}
