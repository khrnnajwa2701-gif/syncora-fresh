import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { listAdminRefunds } from '../services/wallet.service.js';

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['PENDING', 'COMPLETED', 'FAILED']).optional(),
});

export const adminRefundRouter = Router();

adminRefundRouter.use(authenticate, requirePermission('refund.process'));

adminRefundRouter.get('/', async (req, res) => {
  res.json(await listAdminRefunds(listSchema.parse(req.query)));
});
