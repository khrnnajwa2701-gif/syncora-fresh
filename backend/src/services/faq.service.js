import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

const ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }];

export function listPublishedFaqs({ q }) {
  const where = { isPublished: true };
  if (q) {
    where.OR = ['title', 'content', 'category'].map((field) => ({ [field]: { contains: q, mode: 'insensitive' } }));
  }
  return prisma.faqArticle.findMany({
    where,
    orderBy: ORDER,
    take: 100,
    select: { id: true, title: true, category: true, content: true },
  });
}

export function listAllFaqs() {
  return prisma.faqArticle.findMany({ orderBy: ORDER });
}

export function createFaq(input) {
  return prisma.faqArticle.create({ data: input });
}

export async function updateFaq(id, input) {
  try {
    return await prisma.faqArticle.update({ where: { id }, data: input });
  } catch (error) {
    if (error.code === 'P2025') throw new AppError(404, 'FAQ tidak ditemukan');
    throw error;
  }
}

export async function deleteFaq(id) {
  try {
    return await prisma.faqArticle.delete({ where: { id } });
  } catch (error) {
    if (error.code === 'P2025') throw new AppError(404, 'FAQ tidak ditemukan');
    throw error;
  }
}
