ALTER TABLE "BoardActivity"
    ADD COLUMN "targetType" TEXT,
    ADD COLUMN "targetId" TEXT;

UPDATE "BoardActivity"
SET "targetType" = 'task',
    "targetId" = "taskId"
WHERE "taskId" IS NOT NULL;

CREATE INDEX "BoardActivity_targetType_targetId_createdAt_idx"
    ON "BoardActivity"("targetType", "targetId", "createdAt");
