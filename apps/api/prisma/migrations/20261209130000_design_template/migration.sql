-- CreateTable
CREATE TABLE "DesignTemplate" (
    "id" TEXT NOT NULL,
    "shirtType" "ShirtType" NOT NULL,
    "name" TEXT NOT NULL,
    "occasions" TEXT[],
    "style" TEXT NOT NULL,
    "defaults" JSONB NOT NULL DEFAULT '{}',
    "promptHint" TEXT NOT NULL,
    "imageFileId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DesignTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DesignTemplate_shirtType_active_sortOrder_idx" ON "DesignTemplate"("shirtType", "active", "sortOrder");

-- AddForeignKey
ALTER TABLE "DesignTemplate" ADD CONSTRAINT "DesignTemplate_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "FileObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

