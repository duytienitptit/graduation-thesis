-- The customer text editor is gone (phase 14). Its saved images stay, as AI images.
UPDATE "DesignVersion" SET "source" = 'AI' WHERE "source" = 'TEXT';
-- AlterEnum
BEGIN;
CREATE TYPE "DesignVersionSource_new" AS ENUM ('AI', 'DESIGNER');
ALTER TABLE "DesignVersion" ALTER COLUMN "source" TYPE "DesignVersionSource_new" USING ("source"::text::"DesignVersionSource_new");
ALTER TYPE "DesignVersionSource" RENAME TO "DesignVersionSource_old";
ALTER TYPE "DesignVersionSource_new" RENAME TO "DesignVersionSource";
DROP TYPE "public"."DesignVersionSource_old";
COMMIT;

-- AlterTable
ALTER TABLE "AiJob" DROP COLUMN "textVersionId";

-- AlterTable
ALTER TABLE "DesignVersion" DROP COLUMN "textLayers";

