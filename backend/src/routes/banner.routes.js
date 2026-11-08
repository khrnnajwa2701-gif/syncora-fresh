import express, { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as banners from '../services/banner.service.js';
import { ALLOWED_TYPES, MAX_FILE_SIZE } from '../services/supportAttachment.service.js';
import { AppError } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';

const idParamSchema = z.object({ id: z.uuid('Banner tidak valid') });

// Link hanya boleh ke halaman toko sendiri (diawali satu "/") atau alamat https.
const linkUrl = z.string().trim().max(300)
  .refine((value) => value === '' || /^\/(?!\/)\S*$/.test(value) || /^https:\/\/[^\s/]+\.\S+$/.test(value),
    'Link harus diawali / untuk halaman toko, atau https:// untuk situs lain')
  .transform((value) => value || null);

const bannerFields = {
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(120),
  description: z.string().trim().max(300).transform((value) => value || null),
  linkUrl,
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
};
const createBannerSchema = z.strictObject(bannerFields).partial().required({ title: true });
const updateBannerSchema = z.strictObject(bannerFields).partial()
  .refine((value) => Object.keys(value).length > 0, 'Tidak ada perubahan');

const imageParser = express.raw({ type: ALLOWED_TYPES, limit: MAX_FILE_SIZE });
function rawImage(req, res, next) {
  imageParser(req, res, (error) => {
    if (error?.type === 'entity.too.large') {
      next(new AppError(413, 'Ukuran gambar maksimal 2 MB'));
      return;
    }
    next(error);
  });
}

function sendImage(res, { data, mimeType }, cacheControl) {
  res.set({
    'Content-Type': mimeType,
    'Content-Length': String(data.length),
    'Cache-Control': cacheControl,
    'Content-Security-Policy': "default-src 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(data);
}

// ---------- Publik: /api/banners ----------

export const bannerRouter = Router();

bannerRouter.get('/', async (req, res) => {
  res.json({ banners: await banners.listActiveBanners() });
});

bannerRouter.get('/:id/image', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  sendImage(res, await banners.readBannerImage(id, { activeOnly: true }), 'public, max-age=300');
});

// ---------- Panel: /api/admin/banners ----------

export const adminBannerRouter = Router();
adminBannerRouter.use(authenticate, requirePermission('banner.manage'));

adminBannerRouter.get('/', async (req, res) => {
  res.json({ banners: await banners.listAllBanners() });
});

adminBannerRouter.post('/', async (req, res) => {
  const banner = await banners.createBanner(createBannerSchema.parse(req.body));
  await audit(req, 'banner.create', 'banner', banner.id, { title: banner.title });
  res.status(201).json({ banner });
});

adminBannerRouter.patch('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const input = updateBannerSchema.parse(req.body);
  const banner = await banners.updateBanner(id, input);
  await audit(req, 'banner.update', 'banner', id, { fields: Object.keys(input) });
  res.json({ banner });
});

adminBannerRouter.delete('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const removed = await banners.deleteBanner(id);
  await audit(req, 'banner.delete', 'banner', id, { title: removed.title });
  res.json({ message: 'Banner dihapus' });
});

adminBannerRouter.put('/:id/image', rawImage, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const banner = await banners.saveBannerImage(id, {
    buffer: req.body,
    declaredType: (req.get('content-type') ?? '').split(';')[0].trim().toLowerCase(),
  });
  await audit(req, 'banner.image', 'banner', id);
  res.json({ banner });
});

adminBannerRouter.get('/:id/image', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  sendImage(res, await banners.readBannerImage(id, { activeOnly: false }), 'private, no-store');
});
