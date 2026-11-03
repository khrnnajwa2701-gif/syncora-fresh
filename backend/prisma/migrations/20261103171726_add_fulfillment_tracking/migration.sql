-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "provider_message" TEXT,
ADD COLUMN     "serial_number" TEXT;

-- CreateTable
CREATE TABLE "provider_logs" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "status" VARCHAR(30),
    "rc" VARCHAR(10),
    "message" TEXT,
    "price" DECIMAL(14,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "provider_logs_order_item_id_created_at_idx" ON "provider_logs"("order_item_id", "created_at");

-- AddForeignKey
ALTER TABLE "provider_logs" ADD CONSTRAINT "provider_logs_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
