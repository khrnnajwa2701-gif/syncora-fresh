import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(255));

export const registerSchema = z.strictObject({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, 'Username 3-30 karakter: huruf, angka, atau garis bawah'),
  email,
  password: z.string().min(8, 'Password minimal 8 karakter').max(128),
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Nomor HP tidak valid').optional(),
});

export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().min(3).max(255),
  password: z.string().min(1).max(128),
});

export const updateProfileSchema = z.strictObject({
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Nomor HP tidak valid').nullable(),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter').max(128),
});

export const forgotPasswordSchema = z.strictObject({
  email,
});

export const resetPasswordSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'Link reset tidak valid'),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter').max(128),
});
