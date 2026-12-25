-- DropIndex
DROP INDEX IF EXISTS "AnswerMemory_userId_platform_questionHash_idx";

-- CreateIndex
CREATE UNIQUE INDEX "AnswerMemory_userId_platform_questionHash_key" ON "AnswerMemory"("userId", "platform", "questionHash");
