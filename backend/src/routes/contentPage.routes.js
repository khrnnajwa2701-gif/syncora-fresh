import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as pages from '../services/contentPage.service.js';
import { audit } from '../utils/audit.js';

const slugParamSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,60}$/, 'Halaman tidak valid') });
const updatePageSchema = z.strictObject({
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(120),
  body: z.string().max(50000, 'Isi halaman terlalu panjang'),
  isPublished: z.boolean(),
}).partial().refine((value) => Object.keys(value).length > 0, 'Tidak ada perubahan');

// ---------- Publik: /api/pages ----------

export const contentPageRouter = Router();

contentPageRouter.get('/', async (req, res) => {
  res.json({ pages: await pages.listPublishedPages() });
});

contentPageRouter.get('/:slug', async (req, res) => {
  const { slug } = slugParamSchema.parse(req.params);
  res.json({ page: await pages.getPublishedPage(slug) });
});

// ---------- Panel: /api/admin/pages ----------

export const adminContentPageRouter = Router();
adminContentPageRouter.use(authenticate, requirePermission('content.manage'));

adminContentPageRouter.get('/', async (req, res) => {
  res.json({ pages: await pages.listAllPages() });
});

adminContentPageRouter.patch('/:slug', async (req, res) => {
  const { slug } = slugParamSchema.parse(req.params);
  const input = updatePageSchema.parse(req.body);
  const page = await pages.updatePage(slug, input);
  await audit(req, 'content.update', 'content_page', slug, { fields: Object.keys(input), isPublished: page.isPublished });
  res.json({ page });
});
