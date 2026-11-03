-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "charged_amount" DECIMAL(14,2),
ADD COLUMN     "fee_amount" DECIMAL(14,2),
ADD COLUMN     "qr_image" TEXT;

CREATE UNIQUE INDEX "payments_one_active_per_order" ON "payments" ("order_id") WHERE "status" = 'UNPAID' AND "order_id" IS NOT NULL;
