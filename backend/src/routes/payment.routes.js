import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as service from '../services/payment.service.js';
import { audit } from '../utils/audit.js';
import { idParamSchema } from '../validators/category.validator.js';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
const paymentListSchema = z.object({
  ...pagination,
  status: z.enum(['UNPAID', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED']).optional(),
});
const webhookListSchema = z.object({
  ...pagination,
  status: z.enum(['RECEIVED', 'PROCESSED', 'REJECTED', 'FAILED']).optional(),
});

export const adminPaymentRouter = Router();

adminPaymentRouter.use(authenticate);

adminPaymentRouter.get('/', requirePermission('transaction.read'), async (req, res) => {
  res.json(await service.listAdminPayments(paymentListSchema.parse(req.query)));
});

adminPaymentRouter.get('/webhooks', requirePermission('transaction.read'), async (req, res) => {
  res.json(await service.listAdminWebhooks(webhookListSchema.parse(req.query)));
});

adminPaymentRouter.post('/:id/recheck', requirePermission('transaction.read', 'order.update'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const payment = await service.recheckPayment(id);
  await audit(req, 'payment.recheck', 'payment', id, { status: payment.status });
  res.json({ payment });
});
