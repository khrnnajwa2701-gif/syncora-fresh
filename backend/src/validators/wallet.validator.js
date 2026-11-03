import { z } from 'zod';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export const paginationQuerySchema = z.object(pagination);

export const createDepositSchema = z.strictObject({
  amount: z.number().int().min(10000, 'Minimal deposit Rp 10.000').max(5000000, 'Maksimal deposit Rp 5.000.000'),
});

export const refundSchema = z.strictObject({
  reason: z.string().trim().min(3, 'Alasan refund wajib diisi').max(500),
});
