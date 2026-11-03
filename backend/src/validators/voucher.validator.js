import { z } from 'zod';

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Format nominal tidak valid');
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,50}$/, 'Kode voucher 3-50 karakter: huruf, angka, garis bawah, atau tanda hubung');

const fields = {
  description: z.string().trim().max(500).nullable(),
  discountType: z.enum(['PERCENT', 'FIXED']),
  discountValue: money,
  maxDiscount: money.nullable(),
  minPurchase: money,
  usageLimit: z.number().int().min(1).nullable(),
  usagePerUser: z.number().int().min(1).nullable(),
  startsAt: z.iso.datetime().nullable(),
  endsAt: z.iso.datetime().nullable(),
  isActive: z.boolean(),
};

export const voucherCodeSchema = code;

export const createVoucherSchema = z.strictObject({
  code,
  discountType: fields.discountType,
  discountValue: fields.discountValue,
  description: fields.description.optional(),
  maxDiscount: fields.maxDiscount.optional(),
  minPurchase: fields.minPurchase.optional(),
  usageLimit: fields.usageLimit.optional(),
  usagePerUser: fields.usagePerUser.optional(),
  startsAt: fields.startsAt.optional(),
  endsAt: fields.endsAt.optional(),
  isActive: fields.isActive.optional(),
});

export const updateVoucherSchema = z
  .strictObject(fields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Tidak ada data yang diubah');

export const previewVoucherSchema = z.strictObject({
  code,
  variantId: z.uuid(),
});
