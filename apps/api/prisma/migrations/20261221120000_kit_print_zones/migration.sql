-- Bigger back name and number: move the shared print points to fit them.
UPDATE "DesignTemplate"
SET "zones" = "zones" || '{"team":{"x":0.5,"y":0.335},"backName":{"x":0.5,"y":0.165},"backNumber":{"x":0.5,"y":0.325}}'::jsonb
WHERE jsonb_typeof("zones"::jsonb) = 'object';
