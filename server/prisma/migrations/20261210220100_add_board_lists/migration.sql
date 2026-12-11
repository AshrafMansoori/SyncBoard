CREATE TABLE "BoardList" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BoardList_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BoardList_projectId_position_idx" ON "BoardList"("projectId", "position");
ALTER TABLE "Project" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "archivedAt" TIMESTAMP(3);

INSERT INTO "BoardList" ("id", "name", "projectId", "position", "updatedAt")
SELECT p."id" || ':todo', 'To do', p."id", 0, CURRENT_TIMESTAMP FROM "Project" p
UNION ALL
SELECT p."id" || ':in-progress', 'In progress', p."id", 1, CURRENT_TIMESTAMP FROM "Project" p
UNION ALL
SELECT p."id" || ':done', 'Done', p."id", 2, CURRENT_TIMESTAMP FROM "Project" p;

ALTER TABLE "Task" ADD COLUMN "listId" TEXT;
ALTER TABLE "Task" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "archivedAt" TIMESTAMP(3);

UPDATE "Task" t
SET "listId" = t."projectId" ||
    CASE t."status"
        WHEN 'IN_PROGRESS' THEN ':in-progress'
        WHEN 'DONE' THEN ':done'
        ELSE ':todo'
    END;

WITH ranked AS (
    SELECT "id", ROW_NUMBER() OVER (PARTITION BY "listId" ORDER BY "createdAt", "id") - 1 AS position
    FROM "Task"
)
UPDATE "Task" t SET "position" = ranked.position FROM ranked WHERE t."id" = ranked."id";

ALTER TABLE "Task" ALTER COLUMN "listId" SET NOT NULL;
CREATE INDEX "Task_listId_position_idx" ON "Task"("listId", "position");
ALTER TABLE "Task" ADD CONSTRAINT "Task_listId_fkey"
    FOREIGN KEY ("listId") REFERENCES "BoardList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BoardList" ADD CONSTRAINT "BoardList_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
