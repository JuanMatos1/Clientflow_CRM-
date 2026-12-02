-- Additive private inquiry threads and recipient-specific in-app alerts.
CREATE TABLE "ChangeInquiry" (
  "id" TEXT PRIMARY KEY,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE RESTRICT,
  "submittedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "submissionKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("submittedById", "submissionKey")
);
CREATE INDEX "ChangeInquiry_businessId_createdAt_id_idx" ON "ChangeInquiry"("businessId", "createdAt", "id");
CREATE TABLE "ChangeInquiryMessage" (
  "id" TEXT PRIMARY KEY,
  "inquiryId" TEXT NOT NULL REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT,
  "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "senderName" TEXT NOT NULL,
  "senderRole" TEXT NOT NULL CHECK ("senderRole" IN ('OWNER', 'DEVELOPER')),
  "submissionKey" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("inquiryId", "senderId", "submissionKey")
);
CREATE INDEX "ChangeInquiryMessage_inquiryId_createdAt_id_idx" ON "ChangeInquiryMessage"("inquiryId", "createdAt", "id");
CREATE TABLE "ChangeInquiryEvent" (
  "id" TEXT PRIMARY KEY,
  "inquiryId" TEXT NOT NULL REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT,
  "actorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "action" TEXT NOT NULL,
  "messageId" TEXT UNIQUE REFERENCES "ChangeInquiryMessage"("id") ON DELETE RESTRICT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ChangeInquiryEvent_inquiryId_createdAt_idx" ON "ChangeInquiryEvent"("inquiryId", "createdAt");
CREATE TABLE "WorkspaceNotification" (
  "id" TEXT PRIMARY KEY,
  "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE RESTRICT,
  "inquiryId" TEXT REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT,
  "eventKey" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("recipientId", "eventKey")
);
CREATE INDEX "WorkspaceNotification_recipientId_readAt_createdAt_id_idx" ON "WorkspaceNotification"("recipientId", "readAt", "createdAt", "id");
