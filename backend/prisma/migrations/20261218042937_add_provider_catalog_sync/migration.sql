-- CreateTable
CREATE TABLE "provider_catalog_syncs" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'IDLE',
    "cursor" TEXT,
    "total_items" INTEGER NOT NULL DEFAULT 0,
    "total_pages" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "started_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "provider_catalog_syncs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "provider_catalog_syncs_provider_id_key" ON "provider_catalog_syncs"("provider_id");

-- AddForeignKey
ALTER TABLE "provider_catalog_syncs" ADD CONSTRAINT "provider_catalog_syncs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
