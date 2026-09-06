/*
  Warnings:

  - You are about to drop the `CardProduct` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Product` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "CardProduct" DROP CONSTRAINT "CardProduct_cardId_fkey";

-- DropForeignKey
ALTER TABLE "CardProduct" DROP CONSTRAINT "CardProduct_productId_fkey";

-- DropTable
DROP TABLE "CardProduct";

-- DropTable
DROP TABLE "Product";
