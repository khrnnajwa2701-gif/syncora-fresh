import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { digiflazz } from '../integrations/digiflazz.js';
import { melo } from '../integrations/melo.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { idParamSchema } from '../validators/category.validator.js';

const DEFAULT_PROVIDER = 'DIGIFLAZZ';
const PRICE_CACHE_MS = 5 * 60 * 1000;
const priceCaches = new Map();

const PROVIDERS = {
  DIGIFLAZZ: { name: 'Digiflazz', adapter: digiflazz, config: settings.digiflazz },
  MELO: { name: 'Melo H2H', adapter: melo, config: settings.melo },
};
const providerCodeSchema = z.enum(['DIGIFLAZZ', 'MELO']).default(DEFAULT_PROVIDER);
const providerQuerySchema = z.object({ provider: providerCodeSchema });

const skuSchema = z.strictObject({
  sku: z.string().trim().regex(/^[A-Za-z0-9_-]{1,100}$/, 'SKU tidak valid').nullable(),
  provider: providerCodeSchema,
});
const fulfillmentSchema = z.strictObject({ fulfillmentType: z.enum(['AUTOMATIC', 'MANUAL']) });

export const providerRouter = Router();

providerRouter.use(authenticate, requirePermission('provider.settings'));

providerRouter.put('/variants/:id/sku', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { sku, provider: providerCode } = skuSchema.parse(req.body);
  const provider = await prisma.provider.upsert({
    where: { code: providerCode },
    update: {},
    create: { code: providerCode, name: PROVIDERS[providerCode].name },
  });
  const variant = await prisma.productVariant.findUnique({ where: { id } });
  if (!variant) throw new AppError(404, 'Variant tidak ditemukan');

  // Satu nominal hanya boleh punya satu provider, supaya cek ulang tidak pernah salah alamat.
  if (sku) {
    const other = await prisma.providerProduct.findFirst({ where: { variantId: id, providerId: { not: provider.id } } });
    if (other) throw new AppError(409, 'Nominal ini sudah dipetakan ke provider lain. Hapus pemetaan itu dulu.');
  }

  try {
    if (sku) {
      await prisma.providerProduct.upsert({
        where: { providerId_variantId: { providerId: provider.id, variantId: id } },
        update: { providerSku: sku, isActive: true },
        create: { providerId: provider.id, variantId: id, providerSku: sku },
      });
    } else {
      await prisma.providerProduct.deleteMany({ where: { providerId: provider.id, variantId: id } });
    }
  } catch (error) {
    if (error.code === 'P2002') throw new AppError(409, 'SKU ini sudah dipakai variant lain');
    throw error;
  }
  const extra = providerCode === DEFAULT_PROVIDER ? {} : { provider: providerCode };
  await audit(req, 'provider.sku.update', 'variant', id, { sku, ...extra });
  res.json({ variantId: id, sku, ...extra });
});

providerRouter.patch('/products/:id/fulfillment', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { fulfillmentType } = fulfillmentSchema.parse(req.body);
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      variants: {
        where: { isActive: true },
        include: { providerProducts: { where: { isActive: true, provider: { isActive: true } } } },
      },
    },
  });
  if (!product) throw new AppError(404, 'Produk tidak ditemukan');

  if (fulfillmentType === 'AUTOMATIC') {
    const incomplete = product.variants.length === 0 || product.variants.some((variant) => variant.providerProducts.length === 0);
    if (incomplete) throw new AppError(400, 'Semua nominal aktif harus punya SKU provider');
  }

  await prisma.product.update({ where: { id }, data: { fulfillmentType } });
  await audit(req, 'provider.fulfillment.update', 'product', id, { fulfillmentType });
  res.json({ productId: id, fulfillmentType });
});

providerRouter.get('/prices', async (req, res) => {
  const { provider: providerCode } = providerQuerySchema.parse(req.query);
  let priceCache = priceCaches.get(providerCode);
  if (!priceCache || Date.now() - priceCache.at > PRICE_CACHE_MS) {
    try {
      priceCache = { at: Date.now(), items: await PROVIDERS[providerCode].adapter.priceList() };
      priceCaches.set(providerCode, priceCache);
    } catch (error) {
      console.error('Gagal mengambil daftar harga:', error.message);
      throw new AppError(503, 'Daftar harga sedang tidak tersedia. Coba lagi beberapa saat lagi.');
    }
  }
  const bySku = new Map(priceCache.items.map((item) => [item.sku, item]));
  const mappings = await prisma.providerProduct.findMany({
    where: { provider: { code: providerCode } },
    include: { variant: { include: { product: { select: { name: true } } } } },
  });

  res.json({
    checkedAt: new Date(priceCache.at),
    items: mappings.map(({ providerSku, variant }) => {
      const remote = bySku.get(providerSku);
      const providerPrice = remote?.price ?? null;
      return {
        variantId: variant.id,
        productName: variant.product.name,
        variantName: variant.name,
        sku: providerSku,
        costPrice: variant.costPrice,
        sellingPrice: variant.sellingPrice,
        providerPrice,
        available: remote?.available ?? false,
        costBelowProvider: providerPrice !== null && variant.costPrice.lessThan(providerPrice),
      };
    }),
  });
});

const logListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.string().trim().min(1).max(30).optional(),
});

providerRouter.get('/balance', async (req, res) => {
  const { provider: providerCode } = providerQuerySchema.parse(req.query);
  const { name, adapter, config } = PROVIDERS[providerCode];
  const base = { mode: config.mode, lowThreshold: config.lowBalance, checkedAt: new Date() };
  try {
    const balance = await adapter.balance();
    res.json({ ...base, ok: true, balance, low: balance < base.lowThreshold });
  } catch (error) {
    console.error(`Gagal mengecek saldo ${name}:`, error.message);
    res.json({ ...base, ok: false, balance: null, low: false, error: `Saldo ${name} tidak dapat diperiksa saat ini.` });
  }
});

providerRouter.get('/logs', async (req, res) => {
  const { page, limit, status } = logListSchema.parse(req.query);
  const where = status ? { status } : {};
  const [logs, total, statuses] = await Promise.all([
    prisma.providerLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        action: true,
        status: true,
        rc: true,
        message: true,
        price: true,
        createdAt: true,
        orderItem: {
          select: {
            productSnapshot: true,
            order: { select: { orderNumber: true } },
          },
        },
      },
    }),
    prisma.providerLog.count({ where }),
    prisma.providerLog.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  res.json({
    logs: logs.map(({ orderItem, ...log }) => ({
      ...log,
      orderNumber: orderItem.order.orderNumber,
      productName: orderItem.productSnapshot?.productName ?? null,
    })),
    statuses: statuses.map((row) => row.status).filter(Boolean).sort(),
    pagination: { page, limit, total },
  });
});
