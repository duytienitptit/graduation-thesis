-- CreateEnum
CREATE TYPE "CustomerReply" AS ENUM ('CONFIRMED', 'CHANGES');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "confirmDueAt" TIMESTAMP(3),
ADD COLUMN     "customerRepliedAt" TIMESTAMP(3),
ADD COLUMN     "customerReply" "CustomerReply";

