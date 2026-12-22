-- Volleyball shirts are not offered since 2026-12-21. The product stays, switched off, because old
-- designs and orders were made from it.
UPDATE "Product" SET "active" = false WHERE "id" = 'volleyball-shirt';
