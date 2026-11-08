import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

export const MIN_PUBLISHED_LENGTH = 20;
const ORDER = ['tentang', 'kontak', 'syarat-ketentuan', 'kebijakan-privasi'];
const NOT_FOUND = 'Halaman tidak ditemukan';

function sortPages(pages) {
  return [...pages].sort((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug));
}

export async function listPublishedPages() {
  const pages = await prisma.contentPage.findMany({
    where: { isPublished: true },
    select: { slug: true, title: true },
  });
  return sortPages(pages);
}

export async function getPublishedPage(slug) {
  const page = await prisma.contentPage.findFirst({
    where: { slug, isPublished: true },
    select: { slug: true, title: true, body: true, updatedAt: true },
  });
  if (!page) throw new AppError(404, NOT_FOUND);
  return page;
}

export async function listAllPages() {
  return sortPages(await prisma.contentPage.findMany());
}

export async function updatePage(slug, input) {
  const current = await prisma.contentPage.findUnique({ where: { slug } });
  if (!current) throw new AppError(404, NOT_FOUND);
  const merged = { ...current, ...input };
  if (merged.isPublished && merged.body.trim().length < MIN_PUBLISHED_LENGTH) {
    throw new AppError(400, `Isi halaman minimal ${MIN_PUBLISHED_LENGTH} karakter sebelum ditampilkan`);
  }
  return prisma.contentPage.update({ where: { slug }, data: input });
}
