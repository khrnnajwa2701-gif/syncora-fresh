import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth.js';
import * as service from '../services/wallet.service.js';
import { idParamSchema } from '../validators/category.validator.js';
import { idempotencyKeySchema } from '../validators/order.validator.js';
import { createDepositSchema, paginationQuerySchema } from '../validators/wallet.validator.js';
import { requireBuyer } from './order.routes.js';

const depositLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
});

export const walletRouter = Router();

walletRouter.use(authenticate, requireBuyer);

walletRouter.get('/', async (req, res) => {
  res.json(await service.getWallet(req.user.id, paginationQuerySchema.parse(req.query)));
});

walletRouter.post('/deposits', depositLimiter, async (req, res) => {
  const key = idempotencyKeySchema.parse(req.get('Idempotency-Key'));
  const { amount } = createDepositSchema.parse(req.body);
  const { deposit, created } = await service.createDeposit(req.user.id, amount, key);
  res.status(created ? 201 : 200).json({ deposit });
});

walletRouter.get('/deposits', async (req, res) => {
  res.json(await service.listOwnDeposits(req.user.id, paginationQuerySchema.parse(req.query)));
});

walletRouter.get('/deposits/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ deposit: await service.getOwnDeposit(req.user.id, id) });
});
