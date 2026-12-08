BEGIN;
ALTER TABLE "User" ADD COLUMN "isMainDeveloper" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD CONSTRAINT "main_requires_developer" CHECK (NOT "isMainDeveloper" OR "isDeveloper");
CREATE UNIQUE INDEX "single_main_developer" ON "User" ("isMainDeveloper") WHERE "isMainDeveloper" = true;
CREATE TABLE "DeveloperAccountEvent" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "targetId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "action" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DeveloperAccountEvent_targetId_createdAt_idx" ON "DeveloperAccountEvent"("targetId", "createdAt");
COMMIT;
