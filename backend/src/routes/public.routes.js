import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { clearMaintenanceCache } from '../middleware/maintenance.js';

// Nomor WhatsApp disimpan dalam format internasional (62...), tanpa spasi atau tanda baca.
const whatsappNumber = z.string().trim()
  .transform((value) => {
    let digits = value.replace(/[\s\-().]/g, '');
    if (digits.startsWith('+')) digits = digits.slice(1);
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    return digits;
  })
  .refine((value) => value === '' || /^62\d{8,13}$/.test(value), 'Nomor WhatsApp harus nomor Indonesia, contoh 081234567890');

const SETTINGS = {
  storeName: z.string().trim().min(2).max(60),
  supportContact: z.string().trim().max(120),
  'support.ticket.enabled': z.boolean(),
  'support.whatsapp.enabled': z.boolean(),
  'support.whatsapp.number': whatsappNumber,
  'support.whatsapp.display_name': z.string().trim().min(2).max(60),
  'support.whatsapp.welcome_message': z.string().trim().min(5).max(300),
  'support.operating_hours': z.string().trim().max(120),
  'maintenance.enabled': z.boolean(),
  'maintenance.message': z.string().trim().max(300),
};
const settingsSchema = z.strictObject(
  Object.fromEntries(Object.entries(SETTINGS).map(([key, schema]) => [key, schema.optional()])),
).refine((data) => Object.keys(data).length > 0, 'Tidak ada data yang diubah');

const orderNumberSchema = z.object({ orderNumber: z.string().trim().toUpperCase().regex(/^SYN-\d{8}-[0-9A-F]{10}$/, 'Nomor pesanan tidak valid') });

async function readSettings() {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: Object.keys(SETTINGS) } } });
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export const publicRouter = Router();

publicRouter.get('/settings', async (req, res) => {
  res.json({ settings: await readSettings() });
});

publicRouter.get(
  '/transactions/:orderNumber',
  rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Terlalu banyak percobaan. Coba lagi nanti.' } }),
  async (req, res) => {
    const { orderNumber } = orderNumberSchema.parse(req.params);
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      select: {
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        createdAt: true,
        items: { select: { productSnapshot: true, fulfillmentStatus: true } },
      },
    });
    if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');

    res.json({
      transaction: {
        orderNumber: order.orderNumber,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        createdAt: order.createdAt,
        items: order.items.map((item) => ({
          productName: item.productSnapshot.productName,
          variantName: item.productSnapshot.variantName,
          fulfillmentStatus: item.fulfillmentStatus,
        })),
      },
    });
  },
);

export const adminSettingsRouter = Router();

adminSettingsRouter.use(authenticate, requirePermission('system.settings'));

adminSettingsRouter.get('/', async (req, res) => {
  res.json({ settings: await readSettings() });
});

adminSettingsRouter.put('/', async (req, res) => {
  const data = settingsSchema.parse(req.body);
  const merged = { ...(await readSettings()), ...data };
  if (merged['support.whatsapp.enabled'] === true && !merged['support.whatsapp.number']) {
    throw new AppError(400, 'Isi nomor WhatsApp sebelum mengaktifkan tombol WhatsApp');
  }
  await prisma.$transaction(
    Object.entries(data).map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value, isPublic: true },
      }),
    ),
  );
  clearMaintenanceCache();
  await audit(req, 'system.settings.update', 'system_setting', null, { keys: Object.keys(data) });
  res.json({ settings: await readSettings() });
});
