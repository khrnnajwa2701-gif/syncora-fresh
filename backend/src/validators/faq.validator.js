import { z } from 'zod';

const text = (min, max, label) => z.string().trim()
  .min(min, `${label} minimal ${min} karakter`)
  .max(max, `${label} maksimal ${max} karakter`);

export const faqIdParamSchema = z.object({ id: z.uuid('FAQ tidak valid') });

export const faqSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().transform((value) => value || undefined),
});

export const createFaqSchema = z.strictObject({
  title: text(5, 200, 'Judul'),
  category: text(2, 60, 'Kategori'),
  content: text(5, 5000, 'Isi'),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export const updateFaqSchema = createFaqSchema.partial()
  .refine((value) => Object.keys(value).length > 0, 'Tidak ada perubahan');
