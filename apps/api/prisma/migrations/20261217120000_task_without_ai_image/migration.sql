-- A customer may ask a designer when the AI failed to make the first image.
ALTER TABLE "Task" ALTER COLUMN "referenceVersionId" DROP NOT NULL;
