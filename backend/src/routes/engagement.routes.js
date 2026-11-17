import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { canReadCost } from '../services/auth.service.js';
import * as engagement from '../services/engagement.service.js';
import * as notifications from '../services/notification.service.js';
import { audit } from '../utils/audit.js';
import { idParamSchema } from '../validators/category.validator.js';
import { paginationQuerySchema } from '../validators/wallet.validator.js';
import { requireBuyer } from './order.routes.js';

const createReviewSchema = z.strictObject({
  orderItemId: z.uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
const reviewStatusSchema = z.strictObject({ status: z.enum(['APPROVED', 'HIDDEN']) });
const adminReviewQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['PENDING', 'APPROVED', 'HIDDEN']).optional(),
});
const slugSchema = z.object({ slug: z.string().max(170) });
const reportQuerySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});

export const reviewRouter = Router();

reviewRouter.get('/product/:slug', async (req, res) => {
  const { slug } = slugSchema.parse(req.params);
  res.json(await engagement.listProductReviews(slug, paginationQuerySchema.parse(req.query)));
});

reviewRouter.post('/', authenticate, requireBuyer, async (req, res) => {
  res.status(201).json({ review: await engagement.createReview(req.user.id, createReviewSchema.parse(req.body)) });
});

reviewRouter.get('/mine', authenticate, requireBuyer, async (req, res) => {
  res.json({ orderItemIds: await engagement.listOwnReviewedItems(req.user.id) });
});

export const adminReviewRouter = Router();

adminReviewRouter.use(authenticate, requirePermission('review.manage'));

adminReviewRouter.get('/', async (req, res) => {
  res.json(await engagement.listAdminReviews(adminReviewQuerySchema.parse(req.query)));
});

adminReviewRouter.patch('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { status } = reviewStatusSchema.parse(req.body);
  const review = await engagement.updateReviewStatus(id, status);
  await audit(req, 'review.status.update', 'review', id, { status });
  res.json({ review });
});

export const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get('/', async (req, res) => {
  res.json(await notifications.listNotifications(req.user.id, paginationQuerySchema.parse(req.query)));
});

notificationRouter.post('/read-all', async (req, res) => {
  await notifications.markAllRead(req.user.id);
  res.json({ message: 'Semua notifikasi ditandai sudah dibaca' });
});

notificationRouter.post('/:id/read', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await notifications.markRead(req.user.id, id);
  res.json({ message: 'Notifikasi ditandai sudah dibaca' });
});

export const reportRouter = Router();

reportRouter.use(authenticate, requirePermission('report.read'));

const COST_REPORT_FIELDS = new Set(['cost', 'grossProfit']);

reportRouter.get('/sales', async (req, res) => {
  const report = await engagement.getSalesReport(reportQuerySchema.parse(req.query));
  if (await canReadCost(req.user)) return res.json({ report });
  // Tanpa cost.read, modal dan laba kotor tidak ikut dikirim.
  const visible = Object.fromEntries(Object.entries(report).filter(([key]) => !COST_REPORT_FIELDS.has(key)));
  return res.json({ report: visible });
});
