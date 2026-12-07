-- AlterTable
ALTER TABLE "DepositPayment" ADD COLUMN     "bankDetails" JSONB,
ADD COLUMN     "checkoutDetails" JSONB,
ADD COLUMN     "paymentCode" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'MOMO',
ADD COLUMN     "qrUrl" TEXT;

-- CreateTable
CREATE TABLE "BankWebhookReceipt" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankWebhookReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BankWebhookReceipt_outcome_createdAt_idx" ON "BankWebhookReceipt"("outcome", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DepositPayment_paymentCode_key" ON "DepositPayment"("paymentCode");

