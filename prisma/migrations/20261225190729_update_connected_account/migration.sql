/*
  Warnings:

  - You are about to drop the column `alias` on the `ConnectedAccount` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "ConnectedAccount" DROP COLUMN "alias",
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "nickname" TEXT;
