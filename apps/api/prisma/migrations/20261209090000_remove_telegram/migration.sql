-- Telegram was removed on 2026-12-09: designers take tasks on the web only.
-- DropForeignKey
ALTER TABLE "TaskNotice" DROP CONSTRAINT "TaskNotice_designerId_fkey";

-- DropForeignKey
ALTER TABLE "TaskNotice" DROP CONSTRAINT "TaskNotice_taskId_fkey";

-- DropForeignKey
ALTER TABLE "TelegramLinkCode" DROP CONSTRAINT "TelegramLinkCode_designerId_fkey";

-- DropIndex
DROP INDEX "DesignerProfile_telegramChatId_key";

-- AlterTable
ALTER TABLE "DesignerProfile" DROP COLUMN "telegramChatId",
DROP COLUMN "telegramUsername";

-- AlterTable
ALTER TABLE "Task" DROP COLUMN "lastChatNoticeAt";

-- DropTable
DROP TABLE "TaskNotice";

-- DropTable
DROP TABLE "TelegramLinkCode";

