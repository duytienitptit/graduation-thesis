BEGIN;

-- Keep numbering and the backfill atomic with respect to live order creation.
LOCK TABLE "Order" IN ACCESS EXCLUSIVE MODE;

CREATE TABLE "OrderCodeCounter" (
  "day" TEXT NOT NULL,
  "lastValue" INTEGER NOT NULL,
  CONSTRAINT "OrderCodeCounter_pkey" PRIMARY KEY ("day")
);

ALTER TABLE "Order" ADD COLUMN "code" TEXT;

-- Prisma timestamp columns store UTC without a timezone. Convert to Vietnam business dates.
WITH dated AS (
  SELECT "id", "createdAt",
    to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYYMMDD') AS day
  FROM "Order"
), numbered AS (
  SELECT "id", day, row_number() OVER (PARTITION BY day ORDER BY "createdAt", "id") AS number
  FROM dated
)
UPDATE "Order" AS orders
SET "code" = 'FAX-' || numbered.day || '-' || lpad(numbered.number::text, greatest(4, length(numbered.number::text)), '0')
FROM numbered
WHERE orders."id" = numbered."id";

INSERT INTO "OrderCodeCounter" ("day", "lastValue")
SELECT split_part("code", '-', 2), max(split_part("code", '-', 3)::integer)
FROM "Order"
GROUP BY split_part("code", '-', 2);

ALTER TABLE "Order" ALTER COLUMN "code" SET NOT NULL;
CREATE UNIQUE INDEX "Order_code_key" ON "Order"("code");

CREATE FUNCTION public.faxtech_assign_order_code() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  business_day text;
  sequence_number integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."code" IS DISTINCT FROM OLD."code" THEN
      RAISE EXCEPTION 'Internal order codes cannot be changed' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."code" IS NOT NULL AND NEW."code" <> '' THEN
    RAISE EXCEPTION 'Internal order codes are assigned automatically' USING ERRCODE = '23514';
  END IF;

  business_day := to_char((NEW."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYYMMDD');
  INSERT INTO public."OrderCodeCounter" ("day", "lastValue")
  VALUES (business_day, 1)
  ON CONFLICT ("day") DO UPDATE
  SET "lastValue" = "OrderCodeCounter"."lastValue" + 1
  RETURNING "lastValue" INTO sequence_number;

  NEW."code" := 'FAX-' || business_day || '-' || lpad(sequence_number::text, greatest(4, length(sequence_number::text)), '0');
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Order_assign_internal_code"
BEFORE INSERT OR UPDATE OF "code" ON "Order"
FOR EACH ROW EXECUTE FUNCTION public.faxtech_assign_order_code();

COMMIT;
