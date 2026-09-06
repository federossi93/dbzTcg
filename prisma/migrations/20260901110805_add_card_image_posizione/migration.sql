-- DropIndex
DROP INDEX "CardImage_listedInSetId_idx";

-- AlterTable
ALTER TABLE "CardImage" ADD COLUMN     "posizione" INTEGER;

-- CreateIndex
CREATE INDEX "CardImage_listedInSetId_posizione_idx" ON "CardImage"("listedInSetId", "posizione");
