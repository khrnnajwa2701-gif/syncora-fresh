import { z } from 'zod';

const fields = {
  name: z.string().trim().min(2).max(100),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Slug hanya huruf kecil, angka, dan tanda hubung').max(120),
  iconUrl: z.url({ protocol: /^https?$/ }).nullable(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0),
};

export const idParamSchema = z.object({ id: z.uuid() });

export const createCategorySchema = z.strictObject({
  name: fields.name,
  slug: fields.slug.optional(),
  iconUrl: fields.iconUrl.optional(),
  isActive: fields.isActive.optional(),
  sortOrder: fields.sortOrder.optional(),
});

export const updateCategorySchema = z
  .strictObject(fields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Tidak ada data yang diubah');
