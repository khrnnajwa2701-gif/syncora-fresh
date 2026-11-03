import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { mapPrismaError, slugify } from '../utils/db.js';

const messages = {
  conflict: 'Slug kategori sudah dipakai',
  notFound: 'Kategori tidak ditemukan',
  inUse: 'Kategori masih memiliki produk',
};

const order = [{ sortOrder: 'asc' }, { name: 'asc' }];

export function listPublicCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: order,
    select: { id: true, name: true, slug: true, iconUrl: true },
  });
}

export function listAllCategories() {
  return prisma.category.findMany({ orderBy: order });
}

export async function createCategory(data) {
  const slug = data.slug ?? slugify(data.name);
  if (!slug) throw new AppError(400, 'Slug kategori tidak bisa dibuat dari nama ini');
  try {
    return await prisma.category.create({ data: { ...data, slug } });
  } catch (error) {
    throw mapPrismaError(error, messages);
  }
}

export async function updateCategory(id, data) {
  try {
    return await prisma.category.update({ where: { id }, data });
  } catch (error) {
    throw mapPrismaError(error, messages);
  }
}

export async function deleteCategory(id) {
  try {
    await prisma.category.delete({ where: { id } });
  } catch (error) {
    throw mapPrismaError(error, messages);
  }
}
