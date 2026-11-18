import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { z } from 'zod';
import { resolveManualItem } from '../services/fulfillment.service.js';
import * as service from '../services/order.service.js';
import * as payments from '../services/payment.service.js';
import * as wallet from '../services/wallet.service.js';
import { refundSchema } from '../validators/wallet.validator.js';
import { AppError } from '../utils/AppError.js';
import { idParamSchema } from '../validators/category.validator.js';
import {
  adminListOrdersQuerySchema,
  createOrderSchema,
  idempotencyKeySchema,
  listOrdersQuerySchema,
} from '../validators/order.validator.js';

const createLimiter = rateLimit({
  windowMs: 60 * 1000,
  // Bisa dinaikkan lewat ORDER_RATE_LIMIT_PER_MINUTE (dipakai tes). Tanpa isian tetap 30.
  limit: Number(process.env.ORDER_RATE_LIMIT_PER_MINUTE) > 0 ? Number(process.env.ORDER_RATE_LIMIT_PER_MINUTE) : 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
});

export function requireBuyer(req, res, next) {
  if (req.user.role.name !== 'BUYER') {
    throw new AppError(403, 'Pembelian hanya untuk akun pembeli');
  }
  next();
}

export const orderRouter = Router();

orderRouter.use(authenticate, requireBuyer);

orderRouter.post('/', createLimiter, async (req, res) => {
  const idempotencyKey = idempotencyKeySchema.parse(req.get('Idempotency-Key'));
  const { order, created } = await service.createOrder(req.user, createOrderSchema.parse(req.body), idempotencyKey);
  res.status(created ? 201 : 200).json({ order });
});

orderRouter.get('/', async (req, res) => {
  res.json(await service.listOwnOrders(req.user.id, listOrdersQuerySchema.parse(req.query)));
});

orderRouter.get('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ order: await service.getOwnOrder(req.user.id, id) });
});

orderRouter.post('/:id/cancel', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ order: await service.cancelOwnOrder(req.user.id, id) });
});

orderRouter.post('/:id/payments/qris', createLimiter, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ payment: await payments.startQrisPayment(req.user.id, id) });
});

orderRouter.post('/:id/payments/wallet', createLimiter, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ order: await wallet.payOrderWithWallet(req.user.id, id) });
});

orderRouter.get('/:id/payment', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json(await payments.getOrderPayment(req.user.id, id));
});

export const adminOrderRouter = Router();

adminOrderRouter.use(authenticate, requirePermission('order.read'));

adminOrderRouter.get('/', async (req, res) => {
  res.json(await service.listAdminOrders(adminListOrdersQuerySchema.parse(req.query)));
});

adminOrderRouter.post('/:id/refund', requirePermission('refund.process'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { reason } = refundSchema.parse(req.body);
  res.status(201).json({ refund: await wallet.refundOrder(req, id, reason) });
});

const resolveSchema = z.strictObject({
  status: z.enum(['SUCCESS', 'FAILED']),
  serialNumber: z.string().trim().max(200).optional(),
});
const itemParamSchema = z.object({ id: z.uuid(), itemId: z.uuid() });

adminOrderRouter.post('/:id/items/:itemId/resolve', requirePermission('order.update'), async (req, res) => {
  const { id, itemId } = itemParamSchema.parse(req.params);
  await resolveManualItem(req, id, itemId, resolveSchema.parse(req.body));
  res.json({ order: await service.getAdminOrder(id) });
});

adminOrderRouter.get('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ order: await service.getAdminOrder(id) });
});



