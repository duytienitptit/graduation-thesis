-- AlterTable
ALTER TABLE "TaskMessage" ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "seenAt" TIMESTAMP(3);


-- Messages from before receipts: one that got an answer was seen, at the latest when the answer came.
UPDATE "TaskMessage" AS m
SET "receivedAt" = answer."at", "seenAt" = answer."at"
FROM (
  SELECT q."id", MIN(a."createdAt") AS "at"
  FROM "TaskMessage" q
  JOIN "TaskMessage" a
    ON a."taskId" = q."taskId" AND a."senderId" <> q."senderId" AND a."createdAt" > q."createdAt"
  GROUP BY q."id"
) AS answer
WHERE m."id" = answer."id";
