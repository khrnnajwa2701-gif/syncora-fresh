import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as service from '../services/voucher.service.js';
import { audit } from '../utils/audit.js';
import { idParamSchema } from '../validators/category.validator.js';
import { createVoucherSchema, previewVoucherSchema, updateVoucherSchema } from '../validators/voucher.validator.js';
import { requireBuyer } from './order.routes.js';

export const voucherRouter = Router();

voucherRouter.post(
  '/preview',
  rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }),
  authenticate,
  requireBuyer,
  async (req, res) => {
    res.json(await service.previewVoucher(req.user.id, previewVoucherSchema.parse(req.body)));
  },
);

export const adminVoucherRouter = Router();

adminVoucherRouter.use(authenticate, requirePermission('voucher.manage'));

adminVoucherRouter.get('/', async (req, res) => {
  res.json({ vouchers: await service.listVouchers() });
});

adminVoucherRouter.post('/', async (req, res) => {
  const voucher = await service.createVoucher(createVoucherSchema.parse(req.body));
  await audit(req, 'voucher.create', 'voucher', voucher.id, { code: voucher.code });
  res.status(201).json({ voucher });
});

adminVoucherRouter.patch('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const voucher = await service.updateVoucher(id, updateVoucherSchema.parse(req.body));
  await audit(req, 'voucher.update', 'voucher', id, { fields: Object.keys(req.body) });
  res.json({ voucher });
});

adminVoucherRouter.delete('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await service.deleteVoucher(id);
  await audit(req, 'voucher.delete', 'voucher', id);
  res.json({ message: 'Voucher dihapus' });
});
