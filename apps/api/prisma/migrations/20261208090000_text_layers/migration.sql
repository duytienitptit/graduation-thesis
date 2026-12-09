-- AlterEnum
ALTER TYPE "DesignVersionSource" ADD VALUE 'TEXT';

-- AlterTable
ALTER TABLE "DesignVersion" ADD COLUMN     "textLayers" JSONB;

