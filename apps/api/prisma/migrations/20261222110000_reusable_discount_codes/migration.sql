-- DropIndex
DROP INDEX "DiscountReservation_discountCodeId_customerId_key";

-- AlterTable
ALTER TABLE "DiscountCode" ADD COLUMN     "reusable" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "DiscountReservation_discountCodeId_customerId_idx" ON "DiscountReservation"("discountCodeId", "customerId");

