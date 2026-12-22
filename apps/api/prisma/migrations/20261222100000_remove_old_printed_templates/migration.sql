-- The owner replaces every printed-shirt template (2026-12-22). The 50 seeded ones go now, with
-- their pictures in assets/templates. Designs and orders made from them keep their own images; a
-- draft that has no image yet must pick a new template. Templates a manager added are kept.
DELETE FROM "DesignTemplate"
WHERE "shirtType" = 'PRINTED'
  AND "id" ~ '^printed-[0-9]{2}-';
