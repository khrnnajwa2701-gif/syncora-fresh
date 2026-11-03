import generatedPrisma from '../../generated/prisma/index.js';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { mapPrismaError } from '../utils/db.js';

const { Decimal } = generatedPrisma.Prisma;
const messages = { conflict: 'Kode voucher sudah dipakai', notFound: 'Voucher tidak ditemukan', inUse: 'Voucher sudah dipakai pesanan. Nonaktifkan saja.' };
const invalid = (message) => new AppError(400, message);

function calculateDiscount(voucher, subtotal) {
  let discount = voucher.discountType === 'PERCENT'
    ? subtotal.times(voucher.discountValue).dividedBy(100)
    : new Decimal(voucher.discountValue);

  if (voucher.maxDiscount && discount.greaterThan(voucher.maxDiscount)) {
    discount = new Decimal(voucher.maxDiscount);
  }
  discount = discount.floor();

  const highest = subtotal.minus(1);
  return discount.greaterThan(highest) ? highest : discount;
}

function assertUsable(voucher, subtotal) {
  const now = new Date();
  if (!voucher || !voucher.isActive) throw invalid('Voucher tidak ditemukan atau tidak aktif');
  if (voucher.startsAt && voucher.startsAt > now) throw invalid('Voucher belum berlaku');
  if (voucher.endsAt && voucher.endsAt < now) throw invalid('Voucher sudah berakhir');
  if (subtotal.lessThan(voucher.minPurchase)) throw invalid('Belanja belum memenuhi minimum voucher');
}

export async function claimVoucher(tx, { code, userId, subtotal }) {
  const [locked] = await tx.$queryRaw`SELECT id FROM vouchers WHERE code = ${code} FOR UPDATE`;
  const voucher = locked ? await tx.voucher.findUnique({ where: { id: locked.id } }) : null;
  assertUsable(voucher, subtotal);

  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) {
    throw invalid('Kuota voucher sudah habis');
  }
  if (voucher.usagePerUser !== null) {
    const used = await tx.order.count({
      where: { voucherId: voucher.id, userId, orderStatus: { not: 'CANCELLED' } },
    });
    if (used >= voucher.usagePerUser) throw invalid('Batas pemakaian voucher untuk akun ini sudah tercapai');
  }

  await tx.voucher.update({ where: { id: voucher.id }, data: { usedCount: { increment: 1 } } });
  return { voucherId: voucher.id, discount: calculateDiscount(voucher, subtotal) };
}

export async function releaseVoucher(tx, voucherId) {
  await tx.$executeRaw`UPDATE vouchers SET used_count = GREATEST(used_count - 1, 0), updated_at = now() WHERE id = ${voucherId}::uuid`;
}

export async function previewVoucher(userId, { code, variantId }) {
  const variant = await prisma.productVariant.findUnique({ where: { id: variantId } });
  if (!variant) throw invalid('Produk tidak tersedia');

  const voucher = await prisma.voucher.findUnique({ where: { code } });
  const subtotal = new Decimal(variant.sellingPrice);
  assertUsable(voucher, subtotal);

  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) {
    throw invalid('Kuota voucher sudah habis');
  }
  if (voucher.usagePerUser !== null) {
    const used = await prisma.order.count({
      where: { voucherId: voucher.id, userId, orderStatus: { not: 'CANCELLED' } },
    });
    if (used >= voucher.usagePerUser) throw invalid('Batas pemakaian voucher untuk akun ini sudah tercapai');
  }

  const discount = calculateDiscount(voucher, subtotal);
  return { code: voucher.code, discount, total: subtotal.minus(discount) };
}

function normalize(data) {
  const output = { ...data };
  for (const key of ['startsAt', 'endsAt']) {
    if (output[key]) output[key] = new Date(output[key]);
  }
  return output;
}

function assertRules(data) {
  if (data.discountType === 'PERCENT' && Number(data.discountValue) > 100) throw invalid('Diskon persen maksimal 100');
  if (Number(data.discountValue) <= 0) throw invalid('Nilai diskon harus lebih dari 0');
  if (data.startsAt && data.endsAt && new Date(data.startsAt) >= new Date(data.endsAt)) {
    throw invalid('Waktu berakhir harus setelah waktu mulai');
  }
}

export function listVouchers() {
  return prisma.voucher.findMany({ orderBy: { createdAt: 'desc' } });
}

export async function createVoucher(data) {
  assertRules(data);
  try {
    return await prisma.voucher.create({ data: normalize(data) });
  } catch (error) {
    throw mapPrismaError(error, messages);
  }
}

export async function updateVoucher(id, data) {
  const current = await prisma.voucher.findUnique({ where: { id } });
  if (!current) throw new AppError(404, messages.notFound);
  assertRules({
    discountType: data.discountType ?? current.discountType,
    discountValue: data.discountValue ?? current.discountValue.toString(),
    startsAt: data.startsAt === undefined ? current.startsAt : data.startsAt,
    endsAt: data.endsAt === undefined ? current.endsAt : data.endsAt,
  });
  return prisma.voucher.update({ where: { id }, data: normalize(data) });
}

export async function deleteVoucher(id) {
  try {
    await prisma.voucher.delete({ where: { id } });
  } catch (error) {
    throw mapPrismaError(error, messages);
  }
}
