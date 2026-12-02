import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
let db: typeof import("../../packages/db/src/index");
let billing: typeof import("../../packages/domain/src/demo-subscriptions");
let access: typeof import("../../packages/domain/src/subscription-access");
let inbox: typeof import("../../packages/domain/src/workspace-inbox");
let owner: string, developer: string, stranger: string, business: string;
describe.sequential("realistic demo subscription lifecycle", () => {
  beforeAll(async () => {
    process.env.PGLITE_DATA_DIR = "memory://"; delete process.env.DATABASE_URL;
    db = await import("../../packages/db/src/index");
    billing = await import("../../packages/domain/src/demo-subscriptions");
    access = await import("../../packages/domain/src/subscription-access");
    inbox = await import("../../packages/domain/src/workspace-inbox");
  }, 30_000);
  beforeEach(async () => {
    [owner, developer, stranger, business] = Array.from({ length: 4 }, randomUUID);
    await db.prisma.user.createMany({ data: [{ id: owner }, { id: developer, isDeveloper: true }, { id: stranger, isDeveloper: true }] });
    await db.prisma.business.create({ data: { id: business, name: "Billing Studio", business_type: "OTHER",
      phone_number: "2125550100", email: "studio@test.invalid",
      employees: { create: { user_id: owner, first_name: "Owner", last_name: "Test", role: "OWNER", hire_date: new Date(), email: `${owner}@test.invalid`, phone_number: "2125550100" } },
      developerAccess: { create: { developerId: developer } },
    } });
    await billing.simulateSubscription(owner, { businessId: business, plan: "CRM", scenario: "ENROLL", expectedVersion: -1 });
  });
  afterAll(async () => { vi.useRealTimers(); await db?.prisma.$disconnect(); });
  const act = (scenario: "PAY_SUCCESS" | "PAY_FAILURE" | "CANCEL" | "RESUME", version: number, plan: "CRM" | "MANAGED" = "CRM") =>
    billing.simulateSubscription(owner, { businessId: business, plan, scenario, expectedVersion: version });

  it("records failed and successful attempts without creating simulated billing notifications", async () => {
    await act("PAY_FAILURE", 0);
    const paid = await act("PAY_SUCCESS", 1);
    expect(access.hasCrmAccess(paid)).toBe(true);
    const records = (await billing.getDemoSubscription(owner, business))!.demoBillingRecords;
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({ amountCents: 7900, currency: "USD", outcome: "SUCCEEDED", periodEnd: paid.periodEnd });
    expect(records[1]).toMatchObject({ outcome: "FAILED", periodStart: null, periodEnd: null });
    expect((await inbox.getWorkspaceInbox(owner)).items).toEqual([]);
    expect((await inbox.getWorkspaceInbox(developer)).unreadCount).toBe(0);
    expect((await inbox.getWorkspaceInbox(stranger)).unreadCount).toBe(0);
  });

  it("schedules cancellation, resumes without payment, and makes repeated actions idempotent", async () => {
    const paid = await act("PAY_SUCCESS", 0);
    const canceled = await act("CANCEL", 1);
    expect(canceled).toMatchObject({ status: "ACTIVE", cancelAtPeriodEnd: true, periodEnd: paid.periodEnd });
    expect(access.hasCrmAccess(canceled)).toBe(true);
    expect((await act("CANCEL", 2)).version).toBe(2);
    const resumed = await act("RESUME", 2);
    expect(resumed).toMatchObject({ cancelAtPeriodEnd: false, periodEnd: paid.periodEnd, version: 3 });
    expect((await act("RESUME", 3)).version).toBe(3);
    expect(await db.prisma.demoBillingRecord.count({ where: { businessId: business } })).toBe(1);
    expect(await db.prisma.demoSubscriptionEvent.count({ where: { businessId: business } })).toBe(4);
    expect((await inbox.getWorkspaceInbox(owner)).items).toEqual([]);
  });

  it("enforces the exact cancellation boundary and requires payment to recover after expiry", async () => {
    const paid = await act("PAY_SUCCESS", 0);
    const scheduled = await act("CANCEL", 1);
    expect(access.hasCrmAccess(scheduled, new Date(paid.periodEnd!.getTime() - 1))).toBe(true);
    expect(access.hasCrmAccess(scheduled, paid.periodEnd!)).toBe(false);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(paid.periodEnd!);
      await expect(act("RESUME", 2)).rejects.toMatchObject({ code: "CONFLICT" });
      const restored = await act("PAY_SUCCESS", 2);
      expect(restored).toMatchObject({ status: "ACTIVE", cancelAtPeriodEnd: false, periodStart: paid.periodEnd });
      expect(access.hasCrmAccess(restored)).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("cancels an unpaid account immediately and retains the legacy no-payment state", async () => {
    const canceled = await act("CANCEL", 0);
    expect(canceled).toMatchObject({ status: "CANCELED", cancelAtPeriodEnd: false });
    expect(await db.prisma.demoBillingRecord.count({ where: { businessId: business } })).toBe(0);
    await expect(act("RESUME", 1)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("creates one payment and audit event without notification noise under concurrent retries", async () => {
    const results = await Promise.allSettled([act("PAY_SUCCESS", 0), act("PAY_SUCCESS", 0)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find(result => result.status === "rejected")).toMatchObject({ reason: { code: "CONFLICT" } });
    expect(await db.prisma.demoBillingRecord.count({ where: { businessId: business } })).toBe(1);
    expect(await db.prisma.demoSubscriptionEvent.count({ where: { businessId: business } })).toBe(2);
    expect((await inbox.getWorkspaceInbox(owner)).unreadCount).toBe(0);
  });

  it("rolls back subscription, payment, and history if payment-record insertion fails", async () => {
    const before = await db.prisma.demoSubscription.findUnique({ where: { businessId: business } });
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_billing_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_billing_notice BEFORE INSERT ON "DemoBillingRecord" FOR EACH ROW EXECUTE FUNCTION reject_billing_notice()`);
    try {
      await expect(act("PAY_SUCCESS", 0)).rejects.toThrow();
      expect(await db.prisma.demoSubscription.findUnique({ where: { businessId: business } })).toEqual(before);
      expect(await db.prisma.demoBillingRecord.count({ where: { businessId: business } })).toBe(0);
      expect(await db.prisma.demoSubscriptionEvent.count({ where: { businessId: business } })).toBe(1);
    } finally {
      await db.prisma.$executeRawUnsafe(`DROP TRIGGER reject_billing_notice ON "DemoBillingRecord"`);
      await db.prisma.$executeRawUnsafe(`DROP FUNCTION reject_billing_notice()`);
    }
  });
});
