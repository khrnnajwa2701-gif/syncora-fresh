import { z } from 'zod';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

const permissions = z.array(z.string().max(100)).max(50);

export const listUsersQuerySchema = z.object({
  ...pagination,
  q: z.string().trim().max(100).optional(),
  role: z.enum(['OWNER', 'ADMIN', 'BUYER']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export const listLogsQuerySchema = z.object(pagination);

export const createAdminSchema = z.strictObject({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, 'Username 3-30 karakter: huruf, angka, atau garis bawah'),
  email: z.string().trim().toLowerCase().pipe(z.email().max(255)),
  password: z.string().min(12, 'Password admin minimal 12 karakter').max(128),
  permissions: permissions.optional(),
});

export const updateStatusSchema = z.strictObject({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export const updatePermissionsSchema = z.strictObject({ permissions });
