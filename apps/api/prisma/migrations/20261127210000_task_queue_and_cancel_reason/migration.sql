-- When a task last entered the queue; existing tasks entered it when they were created.
ALTER TABLE "Task" ADD COLUMN "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "Task" SET "queuedAt" = "createdAt";

-- An admin's reason for cancelling, shown to the customer.
ALTER TABLE "Task" ADD COLUMN "cancelReason" TEXT;
