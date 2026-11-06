import { z } from 'zod';

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
export const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(50).default(20);
const text = (min, max, label) => z.string().trim()
  .min(min, `${label} minimal ${min} karakter`)
  .max(max, `${label} maksimal ${max} karakter`);
const optionalText = (max) => z.string().trim().max(max).optional().transform((value) => value || undefined);

export const ticketIdParamSchema = z.object({ id: z.uuid('Tiket tidak valid') });
export const categoryIdParamSchema = z.object({ categoryId: z.coerce.number().int().positive() });

export const listTicketsQuerySchema = z.object({
  page,
  limit,
  status: z.enum(TICKET_STATUSES).optional(),
});

export const adminListTicketsQuerySchema = z.object({
  page,
  limit,
  status: z.enum(TICKET_STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  q: optionalText(50),
  assigned: z.enum(['me', 'none']).optional(),
});

export const createTicketSchema = z.strictObject({
  categoryId: z.coerce.number().int().positive('Pilih kategori'),
  subject: text(5, 150, 'Judul'),
  description: text(10, 5000, 'Deskripsi'),
  orderNumber: optionalText(40),
});

export const messageSchema = z.strictObject({
  message: text(1, 5000, 'Pesan'),
});

export const statusSchema = z.strictObject({ status: z.enum(TICKET_STATUSES) });
export const prioritySchema = z.strictObject({ priority: z.enum(TICKET_PRIORITIES) });
export const assignSchema = z.strictObject({ adminId: z.uuid('Admin tidak valid').nullable() });

const slug = z.string().trim().toLowerCase().max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug hanya boleh huruf kecil, angka, dan tanda minus');

export const createCategorySchema = z.strictObject({
  name: text(2, 100, 'Nama'),
  slug,
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
  requiresOrder: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const updateCategorySchema = createCategorySchema.partial()
  .refine((value) => Object.keys(value).length > 0, 'Tidak ada perubahan');

export const attachmentIdParamSchema = z.object({ attachmentId: z.uuid('Lampiran tidak valid') });
export const attachmentQuerySchema = z.object({ messageId: z.uuid('Pesan tidak valid').optional() });
