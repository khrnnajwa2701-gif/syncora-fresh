/*
  Warnings:

  - A unique constraint covering the columns `[user_id,idempotency_key]` on the table `orders` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `idempotency_key` to the `orders` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "idempotency_key" VARCHAR(100) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "orders_user_id_idempotency_key_key" ON "orders"("user_id", "idempotency_key");
