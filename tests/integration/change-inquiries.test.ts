import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("../../packages/auth/src/index", () => ({ currentUserId: async () => session.userId }));
let db: typeof import("../../packages/db/src/index");
let inquiries: typeof import("../../packages/domain/src/change-inquiries");
let inbox: typeof import("../../packages/domain/src/workspace-inbox");
let createRoute: typeof import("../../apps/web/app/api/change-requests/route");
let replyRoute: typeof import("../../apps/web/app/api/change-requests/reply/route");
let inboxRoute: typeof import("../../apps/web/app/api/inbox/route");
let readRoute: typeof import("../../apps/web/app/api/inbox/read/route");
let detailRoute: typeof import("../../apps/web/app/api/change-requests/[id]/route");
let owner: string, developer: string, teammate: string, stranger: string, staff: string, otherOwner: string, business: string;
const post = (path: string, body: unknown, origin = "http://localhost") => new Request(`http://localhost${path}`, {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
});
const input = () => ({ businessId: business, title: "Change our opening hours", description: "Please show 9 am to 5 pm on weekdays.", submissionKey: randomUUID() });

describe.sequential("owner/developer change-inquiry conversations", () => {
  beforeAll(async () => {
    process.env.PGLITE_DATA_DIR = "memory://"; delete process.env.DATABASE_URL;
    db = await import("../../packages/db/src/index");
    inquiries = await import("../../packages/domain/src/change-inquiries");
    inbox = await import("../../packages/domain/src/workspace-inbox");
    createRoute = await import("../../apps/web/app/api/change-requests/route");
    replyRoute = await import("../../apps/web/app/api/change-requests/reply/route");
    inboxRoute = await import("../../apps/web/app/api/inbox/route");
    readRoute = await import("../../apps/web/app/api/inbox/read/route");
    detailRoute = await import("../../apps/web/app/api/change-requests/[id]/route");
  }, 30_000);
  beforeEach(async () => {
    [owner, developer, teammate, stranger, staff, otherOwner, business] = Array.from({ length: 7 }, randomUUID);
    await db.prisma.user.createMany({ data: [owner, developer, teammate, stranger, staff, otherOwner].map(id => ({
      id, name: id === owner ? "Casey Owner" : "Developer", isDeveloper: [developer, teammate, stranger].includes(id),
    })) });
    await db.prisma.business.create({ data: { id: business, name: "Inquiry Studio", business_type: "SALON", websitePlan: "FREE",
      phone_number: "2125550100", email: "hello@inquiry.test",
      demoSubscription: { create: { plan: "STANDARD", status: "ACTIVE", periodEnd: new Date(Date.now() + 30 * 86400000) } },
      employees: { create: [owner, staff, otherOwner].map(user_id => ({ user_id, first_name: "Casey", last_name: "Owner",
        email: `${user_id}@test.invalid`, phone_number: "2125550100", hire_date: new Date(), role: user_id === staff ? "STAFF" : "OWNER" })) },
      developerAccess: { create: [developer, teammate].map(developerId => ({ developerId })) },
    } });
    session.userId = owner;
  });
  afterAll(async () => { await db?.prisma.$disconnect(); });

  it("delivers an active Standard owner's inquiry, developer reply, and owner follow-up with saved history", async () => {
    const response = await createRoute.POST(post("/api/change-requests", input()));
    expect(response.status).toBe(200);
    const { id } = await response.json();
    const developerInbox = await inbox.getWorkspaceInbox(developer);
    expect(developerInbox.unreadCount).toBe(1);
    expect(developerInbox.items[0]).toMatchObject({ type: "CHANGE_INQUIRY", href: `/change-requests/${id}` });
    expect((await inbox.getWorkspaceInbox(stranger)).unreadCount).toBe(0);
    session.userId = developer;
    const reply = await replyRoute.POST(post("/api/change-requests/reply", { inquiryId: id, body: "I can update that today.", submissionKey: randomUUID() }));
    expect(reply.status).toBe(200);
    const ownerInbox = await inbox.getWorkspaceInbox(owner);
    expect(ownerInbox.items[0]).toMatchObject({ title: "Your developer replied", href: `/change-requests/${id}`, readAt: null });
    const thread = await inquiries.getChangeInquiry(owner, id);
    expect(thread.messages).toMatchObject([{ senderRole: "DEVELOPER", body: "I can update that today." }]);
    session.userId = owner;
    expect((await replyRoute.POST(post("/api/change-requests/reply", { inquiryId: id, body: "Thank you!", submissionKey: randomUUID() }))).status).toBe(200);
    const reloaded = await inquiries.getChangeInquiry(developer, id);
    expect(reloaded.messages.map(message => message.body)).toEqual(["I can update that today.", "Thank you!"]);
    expect((await inbox.getWorkspaceInbox(developer)).unreadCount).toBe(2);
    expect((await inbox.getWorkspaceInbox(owner)).unreadCount).toBe(1);
    expect(await db.prisma.changeInquiryEvent.count({ where: { inquiryId: id } })).toBe(3);
    expect((await inquiries.listChangeInquiries(owner, business)).inquiries).toMatchObject([{ id, _count: { messages: 2 } }]);
  });

  it("rejects new inquiries before checkout or without an active service, including direct API requests", async () => {
    for (const status of ["PENDING", "PAST_DUE", "CANCELED", "ACTIVE"] as const) {
      await db.prisma.demoSubscription.update({ where: { businessId: business }, data: {
        status, periodEnd: status === "ACTIVE" ? new Date(Date.now() - 1) : new Date(Date.now() + 86400000),
      } });
      const response = await createRoute.POST(post("/api/change-requests", input()));
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: { code: "CONFLICT", message: "Activate a service before messaging your developer." } });
      await expect(inquiries.createChangeInquiry(owner, input())).rejects.toMatchObject({ code: "CONFLICT" });
    }
    expect(await db.prisma.changeInquiry.count({ where: { businessId: business } })).toBe(0);
    expect(await db.prisma.workspaceNotification.count({ where: { businessId: business } })).toBe(0);
    expect(await db.prisma.changeInquiryEvent.count({ where: { inquiry: { businessId: business } } })).toBe(0);
  });

  it("preserves existing conversations and replies after service cancellation", async () => {
    const { id } = await inquiries.createChangeInquiry(owner, input());
    await db.prisma.demoSubscription.update({ where: { businessId: business }, data: { status: "CANCELED" } });
    await inquiries.replyToChangeInquiry(developer, { inquiryId: id, body: "We can discuss your previous inquiry.", submissionKey: randomUUID() });
    expect((await inquiries.getChangeInquiry(owner, id)).messages).toHaveLength(1);
    await inquiries.replyToChangeInquiry(owner, { inquiryId: id, body: "Thank you.", submissionKey: randomUUID() });
    expect((await inquiries.getChangeInquiry(developer, id)).messages).toHaveLength(2);
  });

  it("allows established customers to send new support inquiries after cancellation, expiry, or failed renewal", async () => {
    for (const status of ["CANCELED", "PAST_DUE", "ACTIVE"] as const) {
      await db.prisma.demoSubscription.update({ where: { businessId: business }, data: {
        status, periodStart: new Date(Date.now() - 40 * 86400000), periodEnd: new Date(Date.now() - 10 * 86400000),
      } });
      const response = await createRoute.POST(post("/api/change-requests", input()));
      expect(response.status).toBe(200);
      const { id } = await response.json();
      expect((await inquiries.getChangeInquiry(developer, id)).title).toBe("Change our opening hours");
    }
    expect(await db.prisma.changeInquiry.count({ where: { businessId: business } })).toBe(3);
  });

  it("isolates threads, API reads, senders, recipients, and notification read state", async () => {
    const { id } = await inquiries.createChangeInquiry(owner, input());
    for (const user of [stranger, staff, otherOwner]) {
      session.userId = user;
      expect((await detailRoute.GET(new Request(`http://localhost/api/change-requests/${id}`), { params: Promise.resolve({ id }) })).status).toBe(404);
      expect((await replyRoute.POST(post("/api/change-requests/reply", { inquiryId: id, body: "intrusion", submissionKey: randomUUID() }))).status).toBe(404);
    }
    expect((await inquiries.listChangeInquiries(otherOwner, business)).inquiries).toEqual([]);
    session.userId = owner;
    expect((await createRoute.POST(post("/api/change-requests", { ...input(), senderId: developer }))).status).toBe(400);
    const notice = (await inbox.getWorkspaceInbox(developer)).items[0];
    expect((await readRoute.POST(post("/api/inbox/read", { id: notice.id, source: "workspace" }))).status).toBe(404);
    session.userId = developer;
    expect((await readRoute.POST(post("/api/inbox/read", { id: notice.id, source: "workspace" }))).status).toBe(200);
    expect((await inbox.getWorkspaceInbox(developer)).unreadCount).toBe(0);
    expect((await inbox.getWorkspaceInbox(teammate)).unreadCount).toBe(1);
    expect((await inquiries.getChangeInquiry(owner, id)).messages).toHaveLength(0);
  });

  it("hides notifications and prevents replies after developer grant or owner membership revocation", async () => {
    const { id } = await inquiries.createChangeInquiry(owner, input());
    await inquiries.replyToChangeInquiry(developer, { inquiryId: id, body: "Received", submissionKey: randomUUID() });
    const notice = (await inbox.getWorkspaceInbox(developer)).items[0];
    await db.prisma.developerBusinessAccess.delete({ where: { developerId_businessId: { developerId: developer, businessId: business } } });
    expect((await inbox.getWorkspaceInbox(developer)).items).toEqual([]);
    await expect(inbox.markWorkspaceInboxRead(developer, { id: notice.id, source: "workspace" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(inquiries.replyToChangeInquiry(developer, { inquiryId: id, body: "No", submissionKey: randomUUID() })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await db.prisma.employee.updateMany({ where: { business_id: business, user_id: owner }, data: { is_active: false } });
    await expect(inquiries.getChangeInquiry(owner, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(inbox.getWorkspaceInbox(owner)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const before = await db.prisma.workspaceNotification.count({ where: { recipientId: owner } });
    await inquiries.replyToChangeInquiry(teammate, { inquiryId: id, body: "No recipient remains active", submissionKey: randomUUID() });
    expect(await db.prisma.workspaceNotification.count({ where: { recipientId: owner } })).toBe(before);
  });

  it("deduplicates inquiry and concurrent reply retries and rejects changed content", async () => {
    const data = input();
    const first = await inquiries.createChangeInquiry(owner, data);
    expect(await inquiries.createChangeInquiry(owner, data)).toEqual(first);
    await expect(inquiries.createChangeInquiry(owner, { ...data, title: "Different" })).rejects.toMatchObject({ code: "CONFLICT" });
    const reply = { inquiryId: first.id, body: "Same message", submissionKey: randomUUID() };
    const results = await Promise.all([inquiries.replyToChangeInquiry(developer, reply), inquiries.replyToChangeInquiry(developer, reply)]);
    expect(results[0]).toEqual(results[1]);
    expect(await db.prisma.changeInquiryMessage.count({ where: { inquiryId: first.id } })).toBe(1);
    expect(await db.prisma.workspaceNotification.count({ where: { inquiryId: first.id, recipientId: owner } })).toBe(1);
    await expect(inquiries.replyToChangeInquiry(developer, { ...reply, body: "Different" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("validates text, blocks cross-origin writes, and requires a session", async () => {
    for (const invalid of [{ title: " " }, { description: " " }, { description: "x".repeat(2001) }, { submissionKey: "bad" }])
      expect((await createRoute.POST(post("/api/change-requests", { ...input(), ...invalid }))).status).toBe(400);
    expect((await createRoute.POST(post("/api/change-requests", input(), "https://foreign.test"))).status).toBe(403);
    expect((await createRoute.POST(post("/api/change-requests", { ...input(), businessId: "unknown" }))).status).toBe(404);
    session.userId = "";
    expect((await createRoute.POST(post("/api/change-requests", input()))).status).toBe(401);
    expect((await inboxRoute.GET(new Request("http://localhost/api/inbox"))).status).toBe(401);
    expect((await replyRoute.POST(post("/api/change-requests/reply", {}))).status).toBe(401);
  });

  it("rate-limits new inquiries and replies without charging idempotent retries another slot", async () => {
    let id = "";
    for (let i = 0; i < 10; i++) id = (await inquiries.createChangeInquiry(owner, input())).id;
    await expect(inquiries.createChangeInquiry(owner, input())).rejects.toMatchObject({ code: "RATE_LIMITED" });
    const reply = { inquiryId: id, body: "Reply", submissionKey: randomUUID() };
    await inquiries.replyToChangeInquiry(developer, reply);
    await inquiries.replyToChangeInquiry(developer, reply);
    for (let i = 1; i < 10; i++) await inquiries.replyToChangeInquiry(developer, { ...reply, submissionKey: randomUUID() });
    await expect(inquiries.replyToChangeInquiry(developer, { ...reply, submissionKey: randomUUID() })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(await db.prisma.changeInquiryMessage.count({ where: { inquiryId: id } })).toBe(10);
  });

  it("rolls back an inquiry or reply and its history if notification delivery fails", async () => {
    const { id } = await inquiries.createChangeInquiry(owner, input());
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_inquiry_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_inquiry_notice BEFORE INSERT ON "WorkspaceNotification" FOR EACH ROW EXECUTE FUNCTION reject_inquiry_notice()`);
    try {
      session.userId = developer;
      const response = await replyRoute.POST(post("/api/change-requests/reply", { inquiryId: id, body: "Not saved", submissionKey: randomUUID() }));
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
      expect(await db.prisma.changeInquiryMessage.count({ where: { inquiryId: id } })).toBe(0);
      expect(await db.prisma.changeInquiryEvent.count({ where: { inquiryId: id } })).toBe(1);
      session.userId = owner;
      expect((await createRoute.POST(post("/api/change-requests", input()))).status).toBe(500);
      expect(await db.prisma.changeInquiry.count({ where: { businessId: business } })).toBe(1);
    } finally {
      await db.prisma.$executeRawUnsafe(`DROP TRIGGER reject_inquiry_notice ON "WorkspaceNotification"`);
      await db.prisma.$executeRawUnsafe(`DROP FUNCTION reject_inquiry_notice()`);
    }
  });

  it("paginates equal-time alerts, counts all unread records, and leaves later arrivals unread", async () => {
    const { id } = await inquiries.createChangeInquiry(owner, input());
    const stamp = new Date("2026-01-01T12:00:00Z");
    await db.prisma.workspaceNotification.createMany({ data: Array.from({ length: 30 }, (_, index) => ({
      recipientId: owner, businessId: business, inquiryId: id, eventKey: `page-${index}`,
      type: "INQUIRY_REPLY", title: "Reply", message: "Saved", href: `/change-requests/${id}`, createdAt: stamp,
    })) });
    const first = await inbox.getWorkspaceInbox(owner);
    expect(first.items).toHaveLength(25); expect(first.unreadCount).toBe(30);
    const second = await inbox.getWorkspaceInbox(owner, { before: first.next! });
    expect(second.items).toHaveLength(5);
    expect(new Set([...first.items, ...second.items].map(item => item.id)).size).toBe(30);
    await inbox.markWorkspaceInboxRead(owner, { all: true });
    expect((await inbox.getWorkspaceInbox(owner, { unread: true })).items).toHaveLength(0);
    await inquiries.replyToChangeInquiry(developer, { inquiryId: id, body: "Later reply", submissionKey: randomUUID() });
    expect((await inbox.getWorkspaceInbox(owner)).unreadCount).toBe(1);
  });
});
