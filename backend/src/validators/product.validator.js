import { z } from 'zod';

const price = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Format harga tidak valid');

const inputOption = z.strictObject({
  value: z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Nilai pilihan hanya huruf, angka, titik, strip, dan garis bawah'),
  label: z.string().trim().min(1).max(50),
});

const inputField = z.strictObject({
  key: z.enum(['userId', 'zoneId', 'phone', 'destination', 'voucherCode']),
  label: z.string().trim().min(1).max(50),
  required: z.boolean(),
  options: z
    .array(inputOption)
    .min(2)
    .max(20)
    .refine((list) => new Set(list.map((option) => option.value)).size === list.length, 'Ada pilihan yang dobel')
    .optional(),
});

const productFields = {
  categoryId: z.uuid(),
  name: z.string().trim().min(2).max(150),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Slug hanya huruf kecil, angka, dan tanda hubung').max(170),
  imageUrl: z.url({ protocol: /^https?$/ }).nullable(),
  description: z.string().trim().max(5000).nullable(),
  inputFields: z.array(inputField).max(5),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0),
};

const variantFields = {
  name: z.string().trim().min(1).max(150),
  costPrice: price,
  sellingPrice: price,
  stockStatus: z.enum(['AVAILABLE', 'OUT_OF_STOCK']),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0),
};

const hasChanges = (data) => Object.keys(data).length > 0;

export const createProductSchema = z.strictObject({
  ...productFields,
  slug: productFields.slug.optional(),
  imageUrl: productFields.imageUrl.optional(),
  description: productFields.description.optional(),
  inputFields: productFields.inputFields.optional(),
  isActive: productFields.isActive.optional(),
  sortOrder: productFields.sortOrder.optional(),
});

export const updateProductSchema = z.strictObject(productFields).partial().refine(hasChanges, 'Tidak ada data yang diubah');

export const createVariantSchema = z.strictObject({
  name: variantFields.name,
  costPrice: variantFields.costPrice,
  sellingPrice: variantFields.sellingPrice,
  stockStatus: variantFields.stockStatus.optional(),
  isActive: variantFields.isActive.optional(),
  sortOrder: variantFields.sortOrder.optional(),
});

export const updateVariantSchema = z.strictObject(variantFields).partial().refine(hasChanges, 'Tidak ada data yang diubah');

export const listProductsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const variantParamSchema = z.object({ id: z.uuid(), variantId: z.uuid() });
export const slugParamSchema = z.object({ slug: z.string().max(170) });
