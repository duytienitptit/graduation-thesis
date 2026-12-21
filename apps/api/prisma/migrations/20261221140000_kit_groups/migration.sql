-- Kits that carry a sample name and number: "national" or "custom".
ALTER TABLE "DesignTemplate" ADD COLUMN "kitGroup" TEXT;

-- The older team kits leave the gallery; volleyball is no longer offered. Managers can show them again.
UPDATE "DesignTemplate" SET "active" = false WHERE "shirtType" IN ('FOOTBALL', 'VOLLEYBALL');
