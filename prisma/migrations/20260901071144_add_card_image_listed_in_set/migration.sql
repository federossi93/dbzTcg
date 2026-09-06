-- AlterTable
ALTER TABLE "CardImage" ADD COLUMN     "listedInSetId" INTEGER;

-- CreateIndex
CREATE INDEX "CardImage_listedInSetId_idx" ON "CardImage"("listedInSetId");

-- AddForeignKey
ALTER TABLE "CardImage" ADD CONSTRAINT "CardImage_listedInSetId_fkey" FOREIGN KEY ("listedInSetId") REFERENCES "Set"("id") ON DELETE SET NULL ON UPDATE CASCADE;
