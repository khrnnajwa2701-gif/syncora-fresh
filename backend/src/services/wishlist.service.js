import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

export const MAX_WISHLIST_ITEMS = 100;

function assertBuyer(user) {
  if (user.role.name !== 'BUYER') {
    throw new AppError(403, 'Wishlist hanya untuk akun pembeli');
  }
}

export async function listWishlist(user) {
  assertBuyer(user);
  const items = await prisma.wishlistItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: MAX_WISHLIST_ITEMS,
    select: {
      createdAt: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          isActive: true,
          category: { select: { name: true, slug: true, isActive: true } },
          variants: {
            where: { isActive: true },
            orderBy: { sellingPrice: 'asc' },
            take: 1,
            select: { sellingPrice: true },
          },
        },
      },
    },
  });

  return items.map(({ createdAt, product }) => {
    const { variants, isActive, category, ...rest } = product;
    return {
      savedAt: createdAt,
      available: isActive && category.isActive && variants.length > 0,
      product: { ...rest, category: { name: category.name, slug: category.slug }, startingPrice: variants[0]?.sellingPrice ?? null },
    };
  });
}

export async function addToWishlist(user, productId) {
  assertBuyer(user);
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, category: { isActive: true }, variants: { some: { isActive: true } } },
    select: { id: true },
  });
  if (!product) {
    throw new AppError(404, 'Produk tidak ditemukan');
  }

  const existing = await prisma.wishlistItem.findUnique({
    where: { userId_productId: { userId: user.id, productId } },
    select: { id: true },
  });
  if (existing) {
    return { added: false };
  }
  if (await prisma.wishlistItem.count({ where: { userId: user.id } }) >= MAX_WISHLIST_ITEMS) {
    throw new AppError(400, `Wishlist maksimal ${MAX_WISHLIST_ITEMS} produk`);
  }

  try {
    await prisma.wishlistItem.create({ data: { userId: user.id, productId } });
    return { added: true };
  } catch (error) {
    if (error.code === 'P2002') return { added: false };
    throw error;
  }
}

export async function removeFromWishlist(user, productId) {
  assertBuyer(user);
  const result = await prisma.wishlistItem.deleteMany({ where: { userId: user.id, productId } });
  return { removed: result.count > 0 };
}
