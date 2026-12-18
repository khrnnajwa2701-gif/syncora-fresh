import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { meloReal } from '../integrations/melo.js';

const BATCH_SIZE = 50;
// Batas katalog Melo: 20 request/menit per profil -> 3200ms aman dari HTTP 429.
const PAGE_DELAY_MS = 3200;
const MAX_RETRIES = 8;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getPage(cursor) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await meloReal.catalogPage({
        cursor,
        limit: 500,
      });
    } catch (error) {
      const retryable =
        /HTTP (429|5\d\d)/.test(error.message) ||
        error.message === 'Koneksi ke Melo gagal';

      if (!retryable || attempt >= MAX_RETRIES) throw error;

      const delay = Math.min(15000 * (attempt + 1), 60000);
      console.log(`Retry katalog: ${attempt + 1}/${MAX_RETRIES}. Tunggu ${delay}ms`);
      await wait(delay);
    }
  }
}

function normalizeItems(items) {
  const dedup = new Map();
  for (const item of items) {
    if (
      typeof item.sku_code !== 'string' ||
      item.sku_code.trim().length === 0 ||
      item.sku_code.length > 100 ||
      typeof item.name !== 'string' ||
      item.name.length === 0 ||
      !Number.isFinite(Number(item.price)) ||
      Number(item.price) < 0
    ) {
      continue;
    }
    const providerSku = item.sku_code.trim();
    dedup.set(providerSku, {
      providerSku,
      name: item.name.slice(0, 255),
      typeName: item.type_name ? String(item.type_name).slice(0, 150) : null,
      serverName: item.server_name ? String(item.server_name).slice(0, 150) : null,
      price: String(item.price),
      status: String(item.status ?? 'unknown').slice(0, 30),
      rawData: item,
    });
  }
  return Array.from(dedup.values());
}

async function saveBatch(providerId, items) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    const now = new Date();

    await prisma.$transaction(
      batch.map((item) =>
        prisma.providerCatalogItem.upsert({
          where: {
            providerId_providerSku: {
              providerId,
              providerSku: item.providerSku,
            },
          },
          create: {
            providerId,
            ...item,
            syncedAt: now,
          },
          update: {
            name: item.name,
            typeName: item.typeName,
            serverName: item.serverName,
            price: item.price,
            status: item.status,
            rawData: item.rawData,
            syncedAt: now,
          },
        }),
      ),
    );
  }
}

export async function syncMeloCatalog({ onProgress, force = false } = {}) {
  if (!['sandbox', 'live'].includes(settings.melo.mode)) {
    throw new Error('Sinkronisasi katalog hanya diizinkan pada mode sandbox atau live.');
  }

  const provider = await prisma.provider.findUnique({
    where: { code: 'MELO' },
  });

  if (!provider || !provider.isActive) {
    throw new Error('Provider MELO tidak ditemukan atau tidak aktif.');
  }

  let sync = await prisma.providerCatalogSync.findUnique({
    where: { providerId: provider.id },
  });

  if (sync?.status === 'RUNNING' && !force) {
    throw new Error('Sinkronisasi berstatus RUNNING. Gunakan force=true jika proses sebelumnya terhenti.');
  }

  if (sync?.status === 'COMPLETED' || (sync?.status === 'RUNNING' && force)) {
    sync = await prisma.providerCatalogSync.update({
      where: { providerId: provider.id },
      data: {
        status: 'IDLE',
        cursor: null,
        totalItems: 0,
        totalPages: 0,
        lastError: null,
        completedAt: null,
      },
    });
  }

  if (!sync) {
    sync = await prisma.providerCatalogSync.create({
      data: { providerId: provider.id },
    });
  }

  let cursor = sync.cursor;
  let totalItems = sync.totalItems;
  let totalPages = sync.totalPages;

  await prisma.providerCatalogSync.update({
    where: { providerId: provider.id },
    data: {
      status: 'RUNNING',
      startedAt: new Date(),
      lastError: null,
    },
  });

  try {
    while (true) {
      const page = await getPage(cursor);

      if (page.items.length === 0 && page.hasMore) {
        throw new Error('Halaman kosong tetapi Melo masih melaporkan has_more.');
      }

      const normalized = normalizeItems(page.items);

      if (page.items.length > 0 && normalized.length === 0) {
        throw new Error('Seluruh data halaman tidak valid. Checkpoint tidak dilanjutkan.');
      }

      await saveBatch(provider.id, normalized);

      totalItems += normalized.length;
      totalPages += 1;

      if (page.hasMore && !page.nextCursor) {
        throw new Error('Cursor halaman berikutnya tidak tersedia.');
      }

      cursor = page.hasMore ? page.nextCursor : null;

      await prisma.providerCatalogSync.update({
        where: { providerId: provider.id },
        data: {
          cursor,
          totalItems,
          totalPages,
          status: page.hasMore ? 'RUNNING' : 'COMPLETED',
          completedAt: page.hasMore ? null : new Date(),
        },
      });

      const progress = {
        page: totalPages,
        saved: normalized.length,
        totalItems,
        hasMore: page.hasMore,
      };

      onProgress?.(progress);
      console.log(`Halaman ${totalPages} | Disimpan: ${normalized.length} | Total: ${totalItems}`);

      if (!page.hasMore) {
        return {
          status: 'COMPLETED',
          totalPages,
          totalItems,
        };
      }

      await wait(PAGE_DELAY_MS);
    }
  } catch (error) {
    await prisma.providerCatalogSync.update({
      where: { providerId: provider.id },
      data: {
        status: 'PAUSED',
        cursor,
        totalItems,
        totalPages,
        lastError: String(error.message).slice(0, 500),
      },
    });

    throw error;
  }
}
