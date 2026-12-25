-- Add handoff fields to ClassroomAssignment
ALTER TABLE "ClassroomAssignment" ADD COLUMN "handoffPlatform" TEXT;
ALTER TABLE "ClassroomAssignment" ADD COLUMN "handoffJobId" TEXT;
ALTER TABLE "ClassroomAssignment" ADD COLUMN "handoffReason" TEXT;
ALTER TABLE "ClassroomAssignment" ADD COLUMN "links" JSONB;
ALTER TABLE "ClassroomAssignment" ADD COLUMN "attachments" JSONB;

-- Add new assignment statuses
ALTER TYPE "AssignmentStatus" ADD VALUE IF NOT EXISTS 'HANDED_OFF';
ALTER TYPE "AssignmentStatus" ADD VALUE IF NOT EXISTS 'HANDOFF_BLOCKED';
