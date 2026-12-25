/*
  Warnings:

  - Added the required column `createdBy` to the `AccessCode` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "AccessCode" ADD COLUMN     "createdBy" TEXT NOT NULL,
ADD COLUMN     "maxUses" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "uses" INTEGER NOT NULL DEFAULT 0;
