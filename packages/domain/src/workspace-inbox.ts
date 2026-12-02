/* Combines existing developer alerts with private owner/developer conversation
 * notifications. Counts, pagination, and read mutations use the same access rules. */
import { z } from "zod";
import { domainDatabase as db, type Prisma } from "./queries/membership";
import { DomainError } from "./errors";
import { inquiryOwnerWhere, inquiryDeveloperWhere } from "./change-inquiries";

export const InboxQuery = z.object({ unread: z.boolean().default(false),
  before: z.object({ at: z.string().datetime(), id: z.string().min(1).max(100) }).optional(),
}).strict();
export const InboxRead = z.union([
  z.object({ id: z.string().min(1).max(100), source: z.enum(["workspace", "developer"]) }).strict(),
  z.object({ all: z.literal(true) }).strict(),
]);

async function inboxUser(tx: Prisma.TransactionClient, userId: string) {
  const user = await tx.user.findFirst({ where: { id: userId, mustChangePassword: false,
    OR: [{ isDeveloper: true }, { employees: { some: { role: "OWNER", is_active: true } } }] }, select: { isDeveloper: true } });
  if (!user) throw new DomainError("NOT_FOUND", "Notifications not found");
  return user;
}
const workspaceWhere = (userId: string): Prisma.WorkspaceNotificationWhereInput => ({ recipientId: userId, OR: [
  { business: inquiryDeveloperWhere(userId) },
  { business: inquiryOwnerWhere(userId), OR: [{ inquiryId: null }, { inquiry: { submittedById: userId } }] },
] });
const developerWhere = (userId: string): Prisma.DeveloperNotificationWhereInput => ({ developerId: userId, OR: [
  { businessId: null }, { business: inquiryDeveloperWhere(userId) },
] });

export async function getWorkspaceInbox(userId: string, raw: z.input<typeof InboxQuery> = {}) {
  const input = InboxQuery.parse(raw);
  return db.$transaction(async tx => {
    const user = await inboxUser(tx, userId);
    const newerLimit = input.before ? { OR: [
      { createdAt: { lt: new Date(input.before.at) } },
      { createdAt: new Date(input.before.at), id: { lt: input.before.id } },
    ] } : {};
    const orderBy = [{ createdAt: "desc" as const }, { id: "desc" as const }];
    const [workspace, legacy, workspaceCount, legacyCount] = await Promise.all([
      tx.workspaceNotification.findMany({ where: { AND: [workspaceWhere(userId), newerLimit], ...(input.unread ? { readAt: null } : {}) }, orderBy, take: 26 }),
      user.isDeveloper ? tx.developerNotification.findMany({ where: { AND: [developerWhere(userId), newerLimit], ...(input.unread ? { readAt: null } : {}) }, orderBy, take: 26 }) : [],
      tx.workspaceNotification.count({ where: { ...workspaceWhere(userId), readAt: null } }),
      user.isDeveloper ? tx.developerNotification.count({ where: { ...developerWhere(userId), readAt: null } }) : 0,
    ]);
    const combined = [...workspace.map(item => ({ ...item, source: "workspace" as const })),
      ...legacy.map(item => ({ ...item, source: "developer" as const }))]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    const items = combined.slice(0, 25), last = items.at(-1);
    return { isDeveloper: user.isDeveloper, items: items.map(item => ({ id: item.id, source: item.source,
      title: item.title, message: item.message, type: item.type, href: item.href,
      createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() ?? null })), unreadCount: workspaceCount + legacyCount,
      next: combined.length > 25 && last ? { at: last.createdAt.toISOString(), id: last.id } : null };
  });
}

export async function markWorkspaceInboxRead(userId: string, raw: z.input<typeof InboxRead>) {
  const input = InboxRead.parse(raw);
  return db.$transaction(async tx => {
    const user = await inboxUser(tx, userId);
    if ("all" in input) {
      // Snapshot IDs before updating, so arrivals after this snapshot stay unread.
      const [workspace, legacy] = await Promise.all([
        tx.workspaceNotification.findMany({ where: { ...workspaceWhere(userId), readAt: null }, select: { id: true } }),
        user.isDeveloper ? tx.developerNotification.findMany({ where: { ...developerWhere(userId), readAt: null }, select: { id: true } }) : [],
      ]);
      const now = new Date();
      await tx.workspaceNotification.updateMany({ where: { AND: [workspaceWhere(userId), { id: { in: workspace.map(item => item.id) }, readAt: null }] }, data: { readAt: now } });
      if (user.isDeveloper) await tx.developerNotification.updateMany({ where: { AND: [developerWhere(userId), { id: { in: legacy.map(item => item.id) }, readAt: null }] }, data: { readAt: now } });
      return;
    }
    if (input.source === "developer") {
      if (!user.isDeveloper) throw new DomainError("NOT_FOUND", "Notification not found");
      const exists = await tx.developerNotification.findFirst({ where: { AND: [developerWhere(userId), { id: input.id }] }, select: { id: true } });
      if (!exists) throw new DomainError("NOT_FOUND", "Notification not found");
      await tx.developerNotification.updateMany({ where: { AND: [developerWhere(userId), { id: input.id, readAt: null }] }, data: { readAt: new Date() } });
    } else {
      const exists = await tx.workspaceNotification.findFirst({ where: { AND: [workspaceWhere(userId), { id: input.id }] }, select: { id: true } });
      if (!exists) throw new DomainError("NOT_FOUND", "Notification not found");
      await tx.workspaceNotification.updateMany({ where: { AND: [workspaceWhere(userId), { id: input.id, readAt: null }] }, data: { readAt: new Date() } });
    }
  });
}
