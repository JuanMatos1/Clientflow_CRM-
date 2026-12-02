import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: (name: string) => context.values.has(name) ? { value: context.values.get(name) } : undefined,
  set: (name: string, value: string) => context.values.set(name, value),
  delete: (name: string) => context.values.delete(name),
}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));

const originalNodeEnv = process.env.NODE_ENV;
const password = "a local demo owner password";
const signupInput = {
  first_name: "Casey",
  last_name: "Owner",
  owner_email: "casey@signup.test",
  password,
  password_confirmation: password,
  name: "Casey Studio",
  description: "A local demo business",
  business_type: "SALON",
  email: "hello@casey.test",
  phone_number: "2125550199",
  website_template: "SALON",
  website_plan: "PLUS",
  public_address: "10 Public Main Street",
  opening_hours: "Monday-Friday",
  billing_street: "900 Private Billing Way",
  billing_apt_suite: "Suite 10",
  billing_city: "New York",
  billing_state: "NY",
  billing_zip: "10001",
};

function request(body: unknown) {
  return new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe.sequential("local owner self-signup", () => {
  let db: typeof import("../../packages/db/src/index");
  let auth: typeof import("../../packages/auth/src/index");
  let domain: typeof import("../../packages/domain/src/index");
  let signup: typeof import("../../apps/web/app/api/auth/signup/route");
  let websites: typeof import("../../apps/web/app/api/owner/websites/route");
  let ownerId: string;
  let businessId: string;

  beforeAll(async () => {
    process.env.PGLITE_DATA_DIR = "memory://";
    delete process.env.DATABASE_URL;
    db = await import("../../packages/db/src/index");
    auth = await import("../../packages/auth/src/index");
    domain = await import("../../packages/domain/src/index");
    signup = await import("../../apps/web/app/api/auth/signup/route");
    websites = await import("../../apps/web/app/api/owner/websites/route");
    const { hashPassword } = await import("../../packages/auth/src/password");
    const passwordHash = await hashPassword("a developer account password");
    await db.prisma.user.create({ data: {
      email: "developer@signup.test",
      isDeveloper: true,
      passwordHash,
    } });
  }, 30_000);

  beforeEach(() => {
    process.env.NODE_ENV = "development";
    context.values.clear();
  });

  afterAll(async () => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    await db?.prisma.$disconnect();
  });

  it("creates one isolated owner business, stores private billing data, and signs the owner in", async () => {
    const response = await signup.POST(request(signupInput));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.redirectTo).toMatch(/^\/subscription\?businessId=.+$/);
    expect(context.values.has(auth.SESSION_COOKIE)).toBe(true);

    ownerId = (await auth.currentUserId())!;
    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(user.email).toBe(signupInput.owner_email);
    expect(user.name).toBe("Casey Owner");
    expect(user.mustChangePassword).toBe(false);
    expect(user.emailVerified).toBeNull();

    const business = await db.prisma.business.findFirstOrThrow({
      where: { name: signupInput.name },
      include: { billingAddress: true, employees: true },
    });
    businessId = business.id;
    expect(business.websiteTemplate).toBe("SALON");
    expect(business.websitePlan).toBe("PLUS");
    expect(business.billingAddress).toMatchObject({
      street: signupInput.billing_street,
      apartmentSuite: signupInput.billing_apt_suite,
      city: signupInput.billing_city,
      state: signupInput.billing_state,
      zipCode: signupInput.billing_zip,
    });
    expect(business.employees).toHaveLength(1);
    expect(business.employees[0]).toMatchObject({ user_id: ownerId, role: "OWNER", is_active: true });
    expect(await db.prisma.developerBusinessAccess.count({ where: { businessId } })).toBe(1);
    const notice = await db.prisma.workspaceNotification.findMany({ where: { businessId } });
    expect(notice).toHaveLength(1);
    expect(notice[0]).toMatchObject({ type: "BUSINESS_SIGNUP", title: "New business account", href: `/businesses/${businessId}` });

    const publicSite = await domain.getPublicWebsite(businessId);
    expect(JSON.stringify(publicSite)).not.toContain("Private Billing");
    expect(publicSite).not.toHaveProperty("billingAddress");
    expect(publicSite).not.toHaveProperty("websitePlan");
    expect(await db.prisma.demoSubscription.findUnique({ where: { businessId } })).toMatchObject({ plan: "CRM", status: "PENDING", version: 0 });
    expect(await db.prisma.demoSubscriptionEvent.count({ where: { businessId } })).toBe(1);
    expect(await db.prisma.demoSubscriptionEvent.findFirst({ where: { businessId } })).toMatchObject({ before: { subscription: null } });
    expect(await domain.getWebsiteEditor(ownerId, businessId)).toMatchObject({ id: businessId, maxImages: 20, canSubmitFeatureRequests: false });
    expect(await domain.getCustomerBusinessForUser(ownerId, businessId)).toBeNull();
    await domain.simulateSubscription(ownerId, { businessId, scenario: "PAY_SUCCESS", plan: "CRM", expectedVersion: 0 });
    expect(await domain.getWebsiteEditor(ownerId, businessId)).toMatchObject({ id: businessId });
  });

  it("adds a website to the signed-in owner without changing identity, credentials, or session", async () => {
    await auth.startSession(await auth.authenticate(signupInput.owner_email, password, "owner"));
    const token = context.values.get(auth.SESSION_COOKIE);
    const before = await db.prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    const { owner_email, password: _password, password_confirmation, ...details } = signupInput;
    const response = await websites.POST(request({ ...details, name: "Casey's second website", website_template: "BAKERY" }));
    expect(response.status).toBe(200);
    const { redirectTo } = await response.json();
    const addedId = new URL(redirectTo, "http://localhost").searchParams.get("businessId")!;
    expect(context.values.get(auth.SESSION_COOKIE)).toBe(token);
    expect(await auth.currentUserId()).toBe(ownerId);
    expect(await db.prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).toEqual(before);
    expect((await domain.listOwnerDashboardBusinesses(ownerId)).map(item => item.id)).toEqual(expect.arrayContaining([businessId, addedId]));
    expect(await db.prisma.demoSubscription.findUnique({ where: { businessId: addedId } })).toMatchObject({ status: "PENDING", plan: "CRM" });
    expect(await db.prisma.workspaceNotification.findMany({ where: { businessId: addedId } })).toMatchObject([{ type: "BUSINESS_WEBSITE_CREATED" }]);
    await auth.endSession();
    await auth.startSession(await auth.authenticate(signupInput.owner_email, password, "owner"));
    expect((await domain.listOwnerDashboardBusinesses(ownerId)).map(item => item.id)).toEqual(expect.arrayContaining([businessId, addedId]));
    const count = await db.prisma.business.count();
    expect((await websites.POST(request({ ...details, userId: "someone-else" }))).status).toBe(400);
    expect((await websites.POST(request({ ...details, owner_email: "someone-else@test.invalid" }))).status).toBe(400);
    expect((await websites.POST(request({ ...details, name: "" }))).status).toBe(400);
    expect(await db.prisma.business.count()).toBe(count);
  });

  it("rejects anonymous and developer website creation and rolls back failed notifications", async () => {
    const { owner_email, password: _password, password_confirmation, ...details } = signupInput;
    expect((await websites.POST(request(details))).status).toBe(401);
    await auth.startSession(await auth.authenticate("developer@signup.test", "a developer account password", "developer"));
    expect((await websites.POST(request(details))).status).toBe(404);
    await auth.startSession(await auth.authenticate(signupInput.owner_email, password, "owner"));
    const count = await db.prisma.business.count();
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_added_website_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."type" = 'BUSINESS_WEBSITE_CREATED' THEN RAISE EXCEPTION 'test notification failure'; END IF; RETURN NEW; END $$`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_added_website_notice BEFORE INSERT ON "WorkspaceNotification" FOR EACH ROW EXECUTE FUNCTION reject_added_website_notice()`);
    try {
      expect((await websites.POST(request(details))).status).toBe(500);
      expect(await db.prisma.business.count()).toBe(count);
    } finally {
      await db.prisma.$executeRawUnsafe(`DROP TRIGGER reject_added_website_notice ON "WorkspaceNotification"`);
      await db.prisma.$executeRawUnsafe(`DROP FUNCTION reject_added_website_notice()`);
    }
    process.env.NODE_ENV = "production";
    expect((await websites.POST(request(details))).status).toBe(404);
  });

  it("rejects duplicate email signups without changing existing records", async () => {
    const businessesBefore = await db.prisma.business.count();
    const notificationsBefore = await db.prisma.workspaceNotification.count();
    const response = await signup.POST(request({ ...signupInput, owner_email: signupInput.owner_email.toUpperCase() }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("CONFLICT");
    expect(await db.prisma.business.count()).toBe(businessesBefore);
    expect(await db.prisma.user.count({ where: { email: signupInput.owner_email } })).toBe(1);
    expect(await db.prisma.workspaceNotification.count()).toBe(notificationsBefore);
  });

  it("rolls back a new account if its signup notification cannot be saved", async () => {
    const before = await Promise.all([db.prisma.user.count(), db.prisma.business.count(), db.prisma.workspaceNotification.count()]);
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_signup_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_signup_notice BEFORE INSERT ON "WorkspaceNotification" FOR EACH ROW EXECUTE FUNCTION reject_signup_notice()`);
    try {
      expect((await signup.POST(request({ ...signupInput, owner_email: "notice-failure@signup.test" }))).status).toBe(500);
      expect(await Promise.all([db.prisma.user.count(), db.prisma.business.count(), db.prisma.workspaceNotification.count()])).toEqual(before);
    } finally {
      await db.prisma.$executeRawUnsafe(`DROP TRIGGER reject_signup_notice ON "WorkspaceNotification"`);
      await db.prisma.$executeRawUnsafe(`DROP FUNCTION reject_signup_notice()`);
    }
  });

  it("rolls back owner, business, membership, billing, and subscription when initial history fails", async () => {
    const counts = async () => Promise.all([
      db.prisma.user.count(), db.prisma.business.count(), db.prisma.employee.count(),
      db.prisma.businessBillingAddress.count(), db.prisma.demoSubscription.count(), db.prisma.demoSubscriptionEvent.count(),
    ]);
    const before = await counts();
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_signup_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected history failure'; END $$`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_signup_event BEFORE INSERT ON "DemoSubscriptionEvent" FOR EACH ROW EXECUTE FUNCTION reject_signup_event()`);
    try {
      const response = await signup.POST(request({ ...signupInput, owner_email: "rollback@signup.test" }));
      expect(response.status).toBe(500);
      expect((await response.json()).error).toEqual({ code: "INTERNAL_ERROR", message: "Something went wrong" });
      expect(await counts()).toEqual(before);
      expect(await db.prisma.user.findUnique({ where: { email: "rollback@signup.test" } })).toBeNull();
    } finally {
      await db.prisma.$executeRawUnsafe('DROP TRIGGER reject_signup_event ON "DemoSubscriptionEvent"');
      await db.prisma.$executeRawUnsafe('DROP FUNCTION reject_signup_event()');
    }
  });

  it("does not create accounts for invalid signup details", async () => {
    const response = await signup.POST(request({ ...signupInput, billing_street: " " }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION");
    expect(await db.prisma.user.count({ where: { email: signupInput.owner_email } })).toBe(1);
  });

  it("does not allow an owner to open another owner's website editor", async () => {
    const second = await domain.createLocalOwnerSignup({
      ...signupInput,
      first_name: "Jordan",
      owner_email: "jordan@signup.test",
      email: "hello@jordan.test",
      name: "Jordan Studio",
    });
    await expect(domain.getWebsiteEditor(ownerId, second.business.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(domain.getWebsiteEditor(ownerId, "unknown-business")).rejects.toMatchObject({ code: "NOT_FOUND" });
    const ownedIds = (await domain.listOwnerDashboardBusinesses(ownerId)).map(business => business.id);
    expect(ownedIds).toContain(businessId);
    expect(ownedIds).not.toContain(second.business.id);
  });

  it("requires checkout before a fresh owner can send an inquiry, then delivers developer replies without manual grants", async () => {
    const { randomUUID } = await import("node:crypto");
    const conversation = await import("../../packages/domain/src/change-inquiries");
    const inbox = await import("../../packages/domain/src/workspace-inbox");
    const response = await signup.POST(request({ ...signupInput, owner_email: "conversation@signup.test", website_plan: "FREE" }));
    expect(response.status).toBe(200);
    const userId = (await auth.currentUserId())!;
    const business = (await domain.listOwnerDashboardBusinesses(userId))[0];
    const developer = await db.prisma.user.findUniqueOrThrow({ where: { email: "developer@signup.test" } });
    const draft = { businessId: business.id, title: "Change our homepage", description: "Please add our new hours.", submissionKey: randomUUID() };
    await expect(conversation.createChangeInquiry(userId, draft)).rejects.toMatchObject({ code: "CONFLICT" });
    await domain.simulateSubscription(userId, { businessId: business.id, scenario: "PAY_SUCCESS", plan: "STANDARD", expectedVersion: 0 });
    const inquiry = await conversation.createChangeInquiry(userId, { businessId: business.id, title: "Change our homepage",
      description: "Please add our new hours.", submissionKey: randomUUID() });
    expect((await inbox.getWorkspaceInbox(developer.id)).items.some(item => item.href === `/change-requests/${inquiry.id}`)).toBe(true);
    await conversation.replyToChangeInquiry(developer.id, { inquiryId: inquiry.id, body: "I can help with that.", submissionKey: randomUUID() });
    expect((await inbox.getWorkspaceInbox(userId)).items.some(item => item.title === "Your developer replied")).toBe(true);
    expect((await conversation.getChangeInquiry(userId, inquiry.id)).messages[0].body).toBe("I can help with that.");
  });

  it("returns not-found and creates no account when signup is outside local development", async () => {
    process.env.NODE_ENV = "production";
    const usersBefore = await db.prisma.user.count();
    const response = await signup.POST(request({ ...signupInput, owner_email: "blocked@signup.test" }));
    expect(response.status).toBe(404);
    expect(await db.prisma.user.count()).toBe(usersBefore);
    await expect(domain.createLocalOwnerSignup({ ...signupInput, owner_email: "blocked@signup.test" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const page = await import("../../apps/web/app/signup/page");
    await expect(page.default({ searchParams: Promise.resolve({}) })).rejects.toThrow("NOT_FOUND");
  });
});
