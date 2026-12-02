-- Existing cancellations stay canceled; no historical payment attempts are fabricated.
ALTER TABLE "DemoSubscription" ADD COLUMN "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "DemoBillingRecord" (
  "id" TEXT PRIMARY KEY,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE RESTRICT,
  "actorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "version" INTEGER NOT NULL,
  "plan" "DemoServicePlan" NOT NULL,
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" >= 0),
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "outcome" TEXT NOT NULL CHECK ("outcome" IN ('SUCCEEDED', 'FAILED')),
  "periodStart" TIMESTAMP(3),
  "periodEnd" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("businessId", "version")
);
CREATE INDEX "DemoBillingRecord_businessId_createdAt_id_idx" ON "DemoBillingRecord"("businessId", "createdAt", "id");
