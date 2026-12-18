-- CreateTable
CREATE TABLE "provider_catalog_items" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "provider_sku" VARCHAR(100) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "type_name" VARCHAR(150),
    "server_name" VARCHAR(150),
    "price" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "raw_data" JSONB NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "provider_catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "provider_catalog_items_provider_id_status_idx" ON "provider_catalog_items"("provider_id", "status");

-- CreateIndex
CREATE INDEX "provider_catalog_items_provider_id_name_idx" ON "provider_catalog_items"("provider_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "provider_catalog_items_provider_id_provider_sku_key" ON "provider_catalog_items"("provider_id", "provider_sku");

-- AddForeignKey
ALTER TABLE "provider_catalog_items" ADD CONSTRAINT "provider_catalog_items_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
