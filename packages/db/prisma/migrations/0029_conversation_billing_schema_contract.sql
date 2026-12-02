-- Keep the SQL catalog identical to Prisma. Domain mutations own input bounds
-- and role/outcome validation; append this repair without rewriting applied SQL.
ALTER TABLE "ChangeInquiryMessage" DROP CONSTRAINT "ChangeInquiryMessage_senderRole_check";
ALTER TABLE "DemoBillingRecord" DROP CONSTRAINT "DemoBillingRecord_amountCents_check";
ALTER TABLE "DemoBillingRecord" DROP CONSTRAINT "DemoBillingRecord_outcome_check";

ALTER TABLE "ChangeInquiry" DROP CONSTRAINT "ChangeInquiry_submittedById_submissionKey_key";
CREATE UNIQUE INDEX "ChangeInquiry_submittedById_submissionKey_key" ON "ChangeInquiry"("submittedById", "submissionKey");
ALTER TABLE "ChangeInquiryMessage" DROP CONSTRAINT "ChangeInquiryMessage_inquiryId_senderId_submissionKey_key";
CREATE UNIQUE INDEX "ChangeInquiryMessage_inquiryId_senderId_submissionKey_key" ON "ChangeInquiryMessage"("inquiryId", "senderId", "submissionKey");
ALTER TABLE "ChangeInquiryEvent" DROP CONSTRAINT "ChangeInquiryEvent_messageId_key";
CREATE UNIQUE INDEX "ChangeInquiryEvent_messageId_key" ON "ChangeInquiryEvent"("messageId");
ALTER TABLE "WorkspaceNotification" DROP CONSTRAINT "WorkspaceNotification_recipientId_eventKey_key";
CREATE UNIQUE INDEX "WorkspaceNotification_recipientId_eventKey_key" ON "WorkspaceNotification"("recipientId", "eventKey");
ALTER TABLE "DemoBillingRecord" DROP CONSTRAINT "DemoBillingRecord_businessId_version_key";
CREATE UNIQUE INDEX "DemoBillingRecord_businessId_version_key" ON "DemoBillingRecord"("businessId", "version");

ALTER TABLE "ChangeInquiry" DROP CONSTRAINT "ChangeInquiry_businessId_fkey";
ALTER TABLE "ChangeInquiry" ADD CONSTRAINT "ChangeInquiry_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiry" DROP CONSTRAINT "ChangeInquiry_submittedById_fkey";
ALTER TABLE "ChangeInquiry" ADD CONSTRAINT "ChangeInquiry_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiryMessage" DROP CONSTRAINT "ChangeInquiryMessage_inquiryId_fkey";
ALTER TABLE "ChangeInquiryMessage" ADD CONSTRAINT "ChangeInquiryMessage_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiryMessage" DROP CONSTRAINT "ChangeInquiryMessage_senderId_fkey";
ALTER TABLE "ChangeInquiryMessage" ADD CONSTRAINT "ChangeInquiryMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiryEvent" DROP CONSTRAINT "ChangeInquiryEvent_inquiryId_fkey";
ALTER TABLE "ChangeInquiryEvent" ADD CONSTRAINT "ChangeInquiryEvent_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiryEvent" DROP CONSTRAINT "ChangeInquiryEvent_actorId_fkey";
ALTER TABLE "ChangeInquiryEvent" ADD CONSTRAINT "ChangeInquiryEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChangeInquiryEvent" DROP CONSTRAINT "ChangeInquiryEvent_messageId_fkey";
ALTER TABLE "ChangeInquiryEvent" ADD CONSTRAINT "ChangeInquiryEvent_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChangeInquiryMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkspaceNotification" DROP CONSTRAINT "WorkspaceNotification_recipientId_fkey";
ALTER TABLE "WorkspaceNotification" ADD CONSTRAINT "WorkspaceNotification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkspaceNotification" DROP CONSTRAINT "WorkspaceNotification_businessId_fkey";
ALTER TABLE "WorkspaceNotification" ADD CONSTRAINT "WorkspaceNotification_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkspaceNotification" DROP CONSTRAINT "WorkspaceNotification_inquiryId_fkey";
ALTER TABLE "WorkspaceNotification" ADD CONSTRAINT "WorkspaceNotification_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "ChangeInquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DemoBillingRecord" DROP CONSTRAINT "DemoBillingRecord_businessId_fkey";
ALTER TABLE "DemoBillingRecord" ADD CONSTRAINT "DemoBillingRecord_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DemoBillingRecord" DROP CONSTRAINT "DemoBillingRecord_actorId_fkey";
ALTER TABLE "DemoBillingRecord" ADD CONSTRAINT "DemoBillingRecord_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
