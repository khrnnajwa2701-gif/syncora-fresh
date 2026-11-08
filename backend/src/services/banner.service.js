import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ALLOWED_TYPES, MAX_FILE_SIZE, detectImageType } from './supportAttachment.service.js';

// Gambar banner disimpan di luar folder web publik, dengan nama acak.
export const BANNER_DIR = process.env.BANNER_DIR
  || fileURLToPath(new URL('../../storage/banners/', import.meta.url));
export const MAX_BANNERS = 20;

const NOT_FOUND = 'Banner tidak ditemukan';
const ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }];

function filePath(imageKey) {
  if (!/^[0-9a-f-]{36}$/.test(imageKey)) throw new AppError(404, NOT_FOUND);
  return join(BANNER_DIR, imageKey);
}

function shape({ imageKey, imageType, ...banner }) {
  return { ...banner, hasImage: Boolean(imageKey) };
}

export async function listActiveBanners() {
  const banners = await prisma.banner.findMany({
    where: { isActive: true },
    orderBy: ORDER,
    select: { id: true, title: true, description: true, linkUrl: true, imageKey: true, updatedAt: true },
  });
  return banners.map(shape);
}

export async function listAllBanners() {
  return (await prisma.banner.findMany({ orderBy: ORDER })).map(shape);
}

export async function createBanner(input) {
  if (await prisma.banner.count() >= MAX_BANNERS) {
    throw new AppError(400, `Maksimal ${MAX_BANNERS} banner`);
  }
  return shape(await prisma.banner.create({ data: input }));
}

export async function updateBanner(id, input) {
  try {
    return shape(await prisma.banner.update({ where: { id }, data: input }));
  } catch (error) {
    if (error.code === 'P2025') throw new AppError(404, NOT_FOUND);
    throw error;
  }
}

export async function deleteBanner(id) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner) throw new AppError(404, NOT_FOUND);
  await prisma.banner.delete({ where: { id } });
  if (banner.imageKey) await unlink(filePath(banner.imageKey)).catch(() => {});
  return banner;
}

export async function saveBannerImage(id, { buffer, declaredType }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || !ALLOWED_TYPES.includes(declaredType)) {
    throw new AppError(400, 'Gambar harus JPG, PNG, atau WEBP');
  }
  if (buffer.length > MAX_FILE_SIZE) throw new AppError(413, 'Ukuran gambar maksimal 2 MB');
  const mimeType = detectImageType(buffer);
  if (mimeType !== declaredType) throw new AppError(400, 'Isi file bukan gambar JPG, PNG, atau WEBP yang valid');

  const banner = await prisma.banner.findUnique({ where: { id }, select: { imageKey: true } });
  if (!banner) throw new AppError(404, NOT_FOUND);

  const imageKey = randomUUID();
  await mkdir(BANNER_DIR, { recursive: true, mode: 0o700 });
  await writeFile(filePath(imageKey), buffer, { flag: 'wx', mode: 0o600 });
  try {
    const updated = await prisma.banner.update({ where: { id }, data: { imageKey, imageType: mimeType } });
    if (banner.imageKey) await unlink(filePath(banner.imageKey)).catch(() => {});
    return shape(updated);
  } catch (error) {
    await unlink(filePath(imageKey)).catch(() => {});
    if (error.code === 'P2025') throw new AppError(404, NOT_FOUND);
    throw error;
  }
}

export async function readBannerImage(id, { activeOnly }) {
  const banner = await prisma.banner.findFirst({
    where: { id, ...(activeOnly ? { isActive: true } : {}) },
    select: { imageKey: true, imageType: true },
  });
  if (!banner?.imageKey) throw new AppError(404, 'Gambar banner tidak ditemukan');
  try {
    return { data: await readFile(filePath(banner.imageKey)), mimeType: banner.imageType };
  } catch {
    throw new AppError(404, 'Gambar banner tidak ditemukan');
  }
}
