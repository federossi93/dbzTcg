-- CreateEnum
CREATE TYPE "SetType" AS ENUM ('BOOSTER', 'STORY_BOOSTER', 'MANGA_BOOSTER', 'STARTER_DECK', 'PROMO', 'EVENT_PACK');

-- CreateEnum
CREATE TYPE "CardType" AS ENUM ('LEADER', 'BATTLE', 'EXTRA', 'ENERGY_MARKER');

-- CreateEnum
CREATE TYPE "CardSide" AS ENUM ('FRONT', 'BACK');

-- CreateTable
CREATE TABLE "Set" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SetType" NOT NULL,
    "officialCategoryId" INTEGER NOT NULL,
    "expectedCardCount" INTEGER,

    CONSTRAINT "Set_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Card" (
    "id" SERIAL NOT NULL,
    "cardNo" TEXT NOT NULL,
    "setId" INTEGER NOT NULL,
    "rarity" TEXT,
    "cardType" "CardType" NOT NULL,
    "obtainedFrom" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardFace" (
    "id" SERIAL NOT NULL,
    "cardId" INTEGER NOT NULL,
    "side" "CardSide" NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "cost" INTEGER,
    "specifiedCost" TEXT[],
    "power" INTEGER,
    "comboPower" INTEGER,
    "skills" TEXT[],

    CONSTRAINT "CardFace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trait" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Trait_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceTrait" (
    "faceId" INTEGER NOT NULL,
    "traitId" INTEGER NOT NULL,

    CONSTRAINT "FaceTrait_pkey" PRIMARY KEY ("faceId","traitId")
);

-- CreateTable
CREATE TABLE "CardImage" (
    "id" SERIAL NOT NULL,
    "cardId" INTEGER NOT NULL,
    "side" "CardSide" NOT NULL,
    "variant" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "localPath" TEXT,

    CONSTRAINT "CardImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardProduct" (
    "cardId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,

    CONSTRAINT "CardProduct_pkey" PRIMARY KEY ("cardId","productId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Set_code_key" ON "Set"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Set_officialCategoryId_key" ON "Set"("officialCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Card_cardNo_key" ON "Card"("cardNo");

-- CreateIndex
CREATE INDEX "Card_setId_idx" ON "Card"("setId");

-- CreateIndex
CREATE UNIQUE INDEX "CardFace_cardId_side_key" ON "CardFace"("cardId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "Trait_name_key" ON "Trait"("name");

-- CreateIndex
CREATE UNIQUE INDEX "CardImage_cardId_side_variant_key" ON "CardImage"("cardId", "side", "variant");

-- CreateIndex
CREATE UNIQUE INDEX "Product_name_key" ON "Product"("name");

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_setId_fkey" FOREIGN KEY ("setId") REFERENCES "Set"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardFace" ADD CONSTRAINT "CardFace_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceTrait" ADD CONSTRAINT "FaceTrait_faceId_fkey" FOREIGN KEY ("faceId") REFERENCES "CardFace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceTrait" ADD CONSTRAINT "FaceTrait_traitId_fkey" FOREIGN KEY ("traitId") REFERENCES "Trait"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardImage" ADD CONSTRAINT "CardImage_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardProduct" ADD CONSTRAINT "CardProduct_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardProduct" ADD CONSTRAINT "CardProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
