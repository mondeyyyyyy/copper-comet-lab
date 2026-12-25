/*
  Warnings:

  - You are about to drop the column `hour` on the `Schedule` table. All the data in the column will be lost.
  - You are about to drop the column `minute` on the `Schedule` table. All the data in the column will be lost.
  - You are about to drop the column `taskFilter` on the `Schedule` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Schedule" DROP COLUMN "hour",
DROP COLUMN "minute",
DROP COLUMN "taskFilter",
ADD COLUMN     "lastRunAt" TIMESTAMP(3),
ADD COLUMN     "nextRunAt" TIMESTAMP(3),
ADD COLUMN     "task" TEXT NOT NULL DEFAULT 'all',
ADD COLUMN     "timeOfDay" TEXT NOT NULL DEFAULT '16:00';
