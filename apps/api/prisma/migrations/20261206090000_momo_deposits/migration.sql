-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('CREATING', 'PENDING', 'PAID', 'FAILED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "depositAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "depositId" TEXT,
ADD COLUMN     "depositPaidAt" TIMESTAMP(3),
ADD COLUMN     "depositTransId" TEXT;

-- CreateTable
CREATE TABLE "DepositPayment" (
    "id" TEXT NOT NULL,
    "lockedProductId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" "DepositStatus" NOT NULL DEFAULT 'CREATING',
    "amount" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "partnerCode" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "payUrl" TEXT,
    "resultCode" INTEGER,
    "transId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepositPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DepositPayment_transId_key" ON "DepositPayment"("transId");

-- CreateIndex
CREATE INDEX "DepositPayment_lockedProductId_createdAt_idx" ON "DepositPayment"("lockedProductId", "createdAt");

-- CreateIndex
CREATE INDEX "DepositPayment_customerId_status_idx" ON "DepositPayment"("customerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Order_depositId_key" ON "Order"("depositId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "DepositPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositPayment" ADD CONSTRAINT "DepositPayment_lockedProductId_fkey" FOREIGN KEY ("lockedProductId") REFERENCES "LockedProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositPayment" ADD CONSTRAINT "DepositPayment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

