-- CreateTable
CREATE TABLE "faq_articles" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "content" TEXT NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "faq_articles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "faq_articles_is_published_sort_order_idx" ON "faq_articles"("is_published", "sort_order");

-- Izin baru untuk mengelola FAQ. Owner otomatis memiliki semua izin.
INSERT INTO "permissions" ("key") VALUES ('faq.manage') ON CONFLICT ("key") DO NOTHING;

-- Memindahkan FAQ yang sebelumnya tertulis di kode ke database, isinya sama persis.
INSERT INTO "faq_articles" ("id", "title", "category", "content", "is_published", "sort_order", "updated_at") VALUES
  (gen_random_uuid(), 'Bagaimana cara membeli?', 'Cara membeli produk', 'Pilih produk dan nominal, isi data tujuan, pilih metode pembayaran, lalu buat pesanan. Kamu perlu masuk ke akun untuk membeli.', true, 10, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Metode pembayaran apa saja yang tersedia?', 'Pembayaran', 'QRIS dan Saldo SYNCORA. QRIS bisa dibayar dengan aplikasi e-wallet atau mobile banking yang mendukung QRIS.', true, 20, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Berapa lama QRIS berlaku?', 'Pembayaran', 'Batas waktunya tertulis di halaman pembayaran. Kalau sudah lewat dan belum dibayar, buat QRIS baru dari halaman pesanan.', true, 30, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Bagaimana kalau pesanan gagal?', 'Refund', 'Kalau pengiriman dinyatakan gagal, dana dikembalikan ke Saldo SYNCORA, dan bisa dipakai untuk pembelian berikutnya.', true, 40, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Apa arti status Diproses admin?', 'Cek transaksi', 'Pesananmu sudah dibayar dan sedang dikerjakan secara manual oleh admin. Statusnya akan berubah setelah selesai.', true, 50, CURRENT_TIMESTAMP);
