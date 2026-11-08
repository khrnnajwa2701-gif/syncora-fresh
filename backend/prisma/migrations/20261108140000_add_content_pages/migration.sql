-- CreateTable
CREATE TABLE "content_pages" (
    "slug" VARCHAR(60) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "content_pages_pkey" PRIMARY KEY ("slug")
);

-- Izin baru untuk mengelola halaman konten. Owner otomatis memiliki semua izin.
INSERT INTO "permissions" ("key") VALUES ('content.manage') ON CONFLICT ("key") DO NOTHING;

-- Empat halaman dibuat kosong dan tersembunyi. Isinya diisi Owner dari panel.
INSERT INTO "content_pages" ("slug", "title", "updated_at") VALUES
  ('tentang', 'Tentang SYNCORA', CURRENT_TIMESTAMP),
  ('kontak', 'Kontak Kami', CURRENT_TIMESTAMP),
  ('syarat-ketentuan', 'Syarat & Ketentuan', CURRENT_TIMESTAMP),
  ('kebijakan-privasi', 'Kebijakan Privasi', CURRENT_TIMESTAMP);
