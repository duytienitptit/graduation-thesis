-- CreateEnum
CREATE TYPE "ShirtType" AS ENUM ('PRINTED', 'FOOTBALL', 'VOLLEYBALL');

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shirtType" "ShirtType" NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "basePrice" INTEGER NOT NULL,
    "colours" JSONB NOT NULL,
    "materials" JSONB NOT NULL,
    "sizes" JSONB NOT NULL,
    "discounts" JSONB NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

