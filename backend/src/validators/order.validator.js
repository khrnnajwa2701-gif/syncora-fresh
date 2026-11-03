import { z } from 'zod';
import { voucherCodeSchema } from './voucher.validator.js';

export const createOrderSchema = z.strictObject({
  paymentMethod: z.enum(['QRIS', 'WALLET']),
  voucherCode: voucherCodeSchema.optional(),
  items: z
    .array(
      z.strictObject({
        variantId: z.uuid(),
        destination: z.record(z.string(), z.string().trim().max(60)),
      }),
    )
    .min(1)
    .max(10),
});

export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9-]{16,100}$/, 'Idempotency-Key tidak valid');

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const adminListOrdersQuerySchema = listOrdersQuerySchema.extend({
  orderStatus: z.enum(['PENDING', 'PAID', 'PROCESSING', 'SUCCESS', 'FAILED', 'REFUNDED', 'CANCELLED']).optional(),
  paymentStatus: z.enum(['UNPAID', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED']).optional(),
  q: z.string().trim().max(100).optional(),
});

