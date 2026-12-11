ALTER TABLE "BoardPresence" DROP CONSTRAINT "BoardPresence_pkey";
ALTER TABLE "BoardPresence" ADD COLUMN "id" TEXT;
ALTER TABLE "BoardPresence" ADD COLUMN "clientId" TEXT;

UPDATE "BoardPresence"
SET "id" = gen_random_uuid()::text,
    "clientId" = 'legacy';

ALTER TABLE "BoardPresence" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "BoardPresence" ALTER COLUMN "clientId" SET NOT NULL;
ALTER TABLE "BoardPresence" ADD CONSTRAINT "BoardPresence_pkey" PRIMARY KEY ("id");
CREATE UNIQUE INDEX "BoardPresence_projectId_userId_clientId_key"
    ON "BoardPresence"("projectId", "userId", "clientId");
