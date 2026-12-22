-- The football and volleyball kits from before the kit groups were hidden since 2026-12-21. They go
-- now, with their pictures in assets/templates. Designs and orders made from them keep their own
-- images; only the name and picture of the original kit are gone. Kits a manager added are kept.
DELETE FROM "DesignTemplate"
WHERE "kitGroup" IS NULL
  AND "id" ~ '^(football|volleyball)-[0-9]{2}-';
