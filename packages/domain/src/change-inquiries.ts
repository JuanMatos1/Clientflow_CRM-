/* Private owner/developer inquiry threads. Authorization, history, throttling,
 * and notification fan-out share the mutation transaction. */
import { createHash } from "node:crypto";
import { z } from "zod";
import { domainDatabase as db, type Prisma } from "./queries/membership";
import { DomainError } from "./errors";
import { canContactDeveloper } from "./subscription-access";

const key = z.string().uuid();
export const ChangeInquiryInput = z.object({
  businessId: z.string().min(1).max(100),
  title: z.string().trim().min(1, "Enter a title.").max(100),
  description: z.string().trim().min(1, "Describe the change.").max(2000),
  submissionKey: key,
}).strict();
export const ChangeInquiryReply = z.object({
  inquiryId: z.string().min(1).max(100),
  body: z.string().trim().min(1, "Enter a reply.").max(2000),
  submissionKey: key,
}).strict();

export const inquiryOwnerWhere = (userId: string): Prisma.BusinessWhereInput => ({
  employees: { some: { user_id: userId, role: "OWNER", is_active: true,
    user: { isDeveloper: false, mustChangePassword: false } } },
});
export const inquiryDeveloperWhere = (userId: string): Prisma.BusinessWhereInput => ({
  developerAccess: { some: { developerId: userId,
    developer: { isDeveloper: true, mustChangePassword: false } } },
});
export const inquiryVisibleWhere = (userId: string): Prisma.ChangeInquiryWhereInput => ({ OR: [
  { submittedById: userId, business: inquiryOwnerWhere(userId) },
  { business: inquiryDeveloperWhere(userId) },
] });

// Lock the authority rows so concurrent revocation cannot be reused for a write.
async function authorize(tx: Prisma.TransactionClient, userId: string, businessId: string) {
  const users = await tx.$queryRaw<Array<{ name: string | null; isDeveloper: boolean }>>`
    SELECT "name", "isDeveloper" FROM "User" WHERE "id" = ${userId}
    AND "mustChangePassword" = false FOR NO KEY UPDATE`;
  const user = users[0];
  if (!user) throw new DomainError("NOT_FOUND", "Business not found");
  const authority = user.isDeveloper
    ? await tx.$queryRaw<Array<{ businessId: string }>>`SELECT "businessId" FROM "DeveloperBusinessAccess"
        WHERE "developerId" = ${userId} AND "businessId" = ${businessId} FOR SHARE`
    : await tx.$queryRaw<Array<{ business_id: string }>>`SELECT "business_id" FROM "Employee"
        WHERE "user_id" = ${userId} AND "business_id" = ${businessId}
        AND "is_active" = true AND "role_id" = 'OWNER' FOR SHARE`;
  if (!authority.length) throw new DomainError("NOT_FOUND", "Business not found");
  const business = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { id: true, name: true } });
  return { business, role: user.isDeveloper ? "DEVELOPER" : "OWNER", name: user.name ?? (user.isDeveloper ? "Developer" : "Business owner") };
}

async function throttle(tx: Prisma.TransactionClient, userId: string, businessId: string, kind: string) {
  const hash = createHash("sha256").update(`change-inquiry:${kind}:${userId}:${businessId}`).digest("hex");
  const now = new Date(), cutoff = new Date(now.getTime() - 15 * 60_000);
  const rows = await tx.$queryRaw<Array<{ attempts: number }>>`
    INSERT INTO "AuthThrottle" ("key", "attempts", "windowStart") VALUES (${hash}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
    "attempts" = CASE WHEN "AuthThrottle"."windowStart" <= ${cutoff} THEN 1 ELSE "AuthThrottle"."attempts" + 1 END,
    "windowStart" = CASE WHEN "AuthThrottle"."windowStart" <= ${cutoff} THEN ${now} ELSE "AuthThrottle"."windowStart" END
    RETURNING "attempts"`;
  if (rows[0].attempts > 10) throw new DomainError("RATE_LIMITED", "Too many messages. Try again in 15 minutes.");
}

async function notifyThread(tx: Prisma.TransactionClient, inquiry: { id: string; businessId: string; submittedById: string; title: string },
  actorId: string, role: string, businessName: string, eventKey: string, initial = false) {
  const recipients = role === "DEVELOPER"
    ? await tx.user.findMany({ where: { id: inquiry.submittedById, mustChangePassword: false, isDeveloper: false,
        employees: { some: { business_id: inquiry.businessId, role: "OWNER", is_active: true } } }, select: { id: true } })
    : await tx.user.findMany({ where: { isDeveloper: true, mustChangePassword: false,
        developerAccess: { some: { businessId: inquiry.businessId } } }, select: { id: true } });
  const data = recipients.filter(user => user.id !== actorId).map(user => ({
    recipientId: user.id, businessId: inquiry.businessId, inquiryId: inquiry.id, eventKey,
    type: initial ? "CHANGE_INQUIRY" : "INQUIRY_REPLY",
    title: initial ? "New change inquiry" : role === "DEVELOPER" ? "Your developer replied" : "Owner replied to an inquiry",
    message: `${businessName}: ${inquiry.title}`,
    href: `/change-requests/${encodeURIComponent(inquiry.id)}`,
  }));
  if (data.length) await tx.workspaceNotification.createMany({ data, skipDuplicates: true });
}

export async function createChangeInquiry(userId: string, raw: z.input<typeof ChangeInquiryInput>) {
  const input = ChangeInquiryInput.parse(raw);
  return db.$transaction(async tx => {
    const actor = await authorize(tx, userId, input.businessId);
    if (actor.role !== "OWNER") throw new DomainError("NOT_FOUND", "Business not found");
    // Billing transitions hold this same business row; recheck service after acquiring it.
    await tx.$queryRaw`SELECT "id" FROM "Business" WHERE "id" = ${actor.business.id} FOR SHARE`;
    const service = await tx.demoSubscription.findUnique({ where: { businessId: actor.business.id } });
    if (!canContactDeveloper(service)) throw new DomainError("CONFLICT", "Activate a service before messaging your developer.");
    // The authority lock also serializes this sender's idempotent submissions.
    const prior = await tx.changeInquiry.findUnique({ where: { submittedById_submissionKey: { submittedById: userId, submissionKey: input.submissionKey } } });
    if (prior) {
      if (prior.businessId !== input.businessId || prior.title !== input.title || prior.description !== input.description)
        throw new DomainError("CONFLICT", "This submission was already used for a different inquiry.");
      return { id: prior.id };
    }
    await throttle(tx, userId, input.businessId, "new");
    const inquiry = await tx.changeInquiry.create({ data: { ...input, submittedById: userId } });
    await tx.changeInquiryEvent.create({ data: { inquiryId: inquiry.id, actorId: userId, action: "SUBMITTED" } });
    await notifyThread(tx, inquiry, userId, actor.role, actor.business.name, `inquiry:${inquiry.id}`, true);
    return { id: inquiry.id };
  });
}

export async function replyToChangeInquiry(userId: string, raw: z.input<typeof ChangeInquiryReply>) {
  const input = ChangeInquiryReply.parse(raw);
  return db.$transaction(async tx => {
    const inquiry = await tx.changeInquiry.findFirst({ where: { id: input.inquiryId, ...inquiryVisibleWhere(userId) } });
    if (!inquiry) throw new DomainError("NOT_FOUND", "Inquiry not found");
    const actor = await authorize(tx, userId, inquiry.businessId);
    if (actor.role === "OWNER" && inquiry.submittedById !== userId) throw new DomainError("NOT_FOUND", "Inquiry not found");
    await tx.$queryRaw`SELECT "id" FROM "ChangeInquiry" WHERE "id" = ${inquiry.id} FOR NO KEY UPDATE`;
    const prior = await tx.changeInquiryMessage.findUnique({ where: { inquiryId_senderId_submissionKey: {
      inquiryId: inquiry.id, senderId: userId, submissionKey: input.submissionKey,
    } } });
    if (prior) {
      if (prior.body !== input.body) throw new DomainError("CONFLICT", "This submission was already used for a different reply.");
      return { id: prior.id };
    }
    await throttle(tx, userId, inquiry.businessId, "reply");
    const message = await tx.changeInquiryMessage.create({ data: {
      ...input, senderId: userId, senderName: actor.name, senderRole: actor.role,
    } });
    await tx.changeInquiryEvent.create({ data: { inquiryId: inquiry.id, actorId: userId, action: "REPLIED", messageId: message.id } });
    await notifyThread(tx, inquiry, userId, actor.role, actor.business.name, `reply:${message.id}`);
    return { id: message.id };
  });
}

export function listChangeInquiryBusinesses(userId: string) {
  return db.business.findMany({ where: { OR: [inquiryOwnerWhere(userId), inquiryDeveloperWhere(userId)] },
    select: { id: true, name: true, websiteTemplate: true, demoSubscription: true }, orderBy: [{ created_at: "desc" }, { id: "desc" }] });
}
export async function listChangeInquiries(userId: string, businessId: string) {
  const business = await db.business.findFirst({ where: { id: businessId, OR: [inquiryOwnerWhere(userId), inquiryDeveloperWhere(userId)] },
    select: { id: true, name: true, websiteTemplate: true, demoSubscription: true } });
  if (!business) throw new DomainError("NOT_FOUND", "Business not found");
  const inquiries = await db.changeInquiry.findMany({ where: { businessId, ...inquiryVisibleWhere(userId) },
    select: { id: true, title: true, description: true, createdAt: true, _count: { select: { messages: true } },
      submittedBy: { select: { name: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return { business, inquiries };
}
export async function getChangeInquiry(userId: string, inquiryId: string) {
  const inquiry = await db.changeInquiry.findFirst({ where: { id: inquiryId, ...inquiryVisibleWhere(userId) },
    include: { business: { select: { id: true, name: true, websiteTemplate: true } },
      submittedBy: { select: { name: true } }, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
  if (!inquiry) throw new DomainError("NOT_FOUND", "Inquiry not found");
  return { id: inquiry.id, business: inquiry.business, title: inquiry.title,
    description: inquiry.description, ownerName: inquiry.submittedBy.name ?? "Business owner",
    createdAt: inquiry.createdAt.toISOString(), messages: inquiry.messages.map(message => ({
      id: message.id, senderName: message.senderName, senderRole: message.senderRole,
      body: message.body, createdAt: message.createdAt.toISOString(),
    })) };
}
