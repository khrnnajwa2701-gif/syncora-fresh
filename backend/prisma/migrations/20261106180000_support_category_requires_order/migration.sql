-- Kategori yang wajib menyertakan pesanan
ALTER TABLE "support_categories" ADD COLUMN "requires_order" BOOLEAN NOT NULL DEFAULT false;

UPDATE "support_categories" SET "requires_order" = true
WHERE "slug" IN ('pembayaran', 'pesanan', 'top-up-produk', 'refund');
