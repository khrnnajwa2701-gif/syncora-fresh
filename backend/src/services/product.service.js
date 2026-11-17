import generatedPrisma from '../../generated/prisma/index.js';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { mapPrismaError, slugify } from '../utils/db.js';

const { Decimal } = generatedPrisma.Prisma;

const productMessages = {
  conflict: 'Slug produk sudah dipakai',
  notFound: 'Produk tidak ditemukan',
  inUse: 'Produk masih memiliki variant. Nonaktifkan saja jika tidak dijual lagi.',
};
const categoryMissing = { ...productMessages, inUse: 'Kategori tidak ditemukan' };
const variantMessages = {
  notFound: 'Variant tidak ditemukan',
  inUse: 'Variant sudah dipakai data lain. Nonaktifkan saja jika tidak dijual lagi.',
};

const order = [{ sortOrder: 'asc' }, { name: 'asc' }];
const publicWhere = {
  isActive: true,
  variants: { some: { isActive: true } },
};

function assertPrice(costPrice, sellingPrice) {
  if (new Decimal(sellingPrice).lessThanOrEqualTo(0)) {
    throw new AppError(400, 'Harga jual harus lebih dari 0');
  }
  if (new Decimal(sellingPrice).lessThan(costPrice)) {
    throw new AppError(400, 'Harga jual tidak boleh di bawah harga modal');
  }
}

export async function listPublicProducts({ q, category, page, limit }) {
  const where = {
    ...publicWhere,
    category: { isActive: true, ...(category ? { slug: category } : {}) },
    ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
  };
  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: order,
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        category: { select: { name: true, slug: true } },
        variants: {
          where: { isActive: true },
          orderBy: { sellingPrice: 'asc' },
          take: 1,
          select: { sellingPrice: true },
        },
      },
    }),
    prisma.product.count({ where }),
  ]);

  return {
    products: products.map(({ variants, ...product }) => ({
      ...product,
      startingPrice: variants[0]?.sellingPrice ?? null,
    })),
    pagination: { page, limit, total },
  };
}

export async function getPublicProduct(slug) {
  const product = await prisma.product.findFirst({
    where: { ...publicWhere, slug, category: { isActive: true } },
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      description: true,
      inputFields: true,
      category: { select: { name: true, slug: true } },
      variants: {
        where: { isActive: true },
        orderBy: { sellingPrice: 'asc' },
        select: { id: true, name: true, sellingPrice: true, stockStatus: true },
      },
    },
  });
  if (!product) throw new AppError(404, productMessages.notFound);
  return product;
}

// Harga modal hanya untuk pemegang izin cost.read. Tanpa izin, kolomnya dibuang dari jawaban.
export function hideCost(variant) {
  const visible = { ...variant };
  delete visible.costPrice;
  return visible;
}

export async function listAdminProducts({ canReadCost = false } = {}) {
  const products = await prisma.product.findMany({
    orderBy: order,
    include: {
      category: { select: { id: true, name: true } },
      variants: {
        orderBy: order,
        include: { providerProducts: { where: { provider: { code: 'DIGIFLAZZ' } }, select: { providerSku: true } } },
      },
    },
  });
  if (canReadCost) return products;
  return products.map((product) => ({ ...product, variants: product.variants.map(hideCost) }));
}

export async function createProduct(data) {
  const slug = data.slug ?? slugify(data.name);
  if (!slug) throw new AppError(400, 'Slug produk tidak bisa dibuat dari nama ini');
  try {
    return await prisma.product.create({ data: { ...data, slug } });
  } catch (error) {
    throw mapPrismaError(error, categoryMissing);
  }
}

export async function updateProduct(id, data) {
  try {
    return await prisma.product.update({ where: { id }, data });
  } catch (error) {
    throw mapPrismaError(error, categoryMissing);
  }
}

export async function deleteProduct(id) {
  try {
    await prisma.product.delete({ where: { id } });
  } catch (error) {
    throw mapPrismaError(error, productMessages);
  }
}

export async function createVariant(productId, data) {
  assertPrice(data.costPrice, data.sellingPrice);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new AppError(404, productMessages.notFound);
  return prisma.productVariant.create({ data: { ...data, productId } });
}

async function findVariant(productId, variantId) {
  const variant = await prisma.productVariant.findFirst({ where: { id: variantId, productId } });
  if (!variant) throw new AppError(404, variantMessages.notFound);
  return variant;
}

export async function updateVariant(productId, variantId, data) {
  const variant = await findVariant(productId, variantId);
  assertPrice(data.costPrice ?? variant.costPrice, data.sellingPrice ?? variant.sellingPrice);
  return prisma.productVariant.update({ where: { id: variantId }, data });
}

export async function deleteVariant(productId, variantId) {
  await findVariant(productId, variantId);
  try {
    await prisma.productVariant.delete({ where: { id: variantId } });
  } catch (error) {
    throw mapPrismaError(error, variantMessages);
  }
}

