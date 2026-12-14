import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
const context = vi.hoisted(() => ({ values: new Map<string, string>(), cookie: {} as Record<string, unknown> }));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: (name: string) => context.values.has(name) ? { value: context.values.get(name) } : undefined,
  set: (name: string, value: string, options: Record<string, unknown>) => { context.values.set(name, value); context.cookie = options; },
  delete: (name: string) => context.values.delete(name),
}) }));
const password = "a private developer passphrase";
let db: typeof import("../../packages/db/src/index");
let auth: typeof import("../../packages/auth/src/index");
let admin: typeof import("../../packages/domain/src/developer-accounts");
let bootstrap: typeof import("../../packages/auth/src/developer-bootstrap");
let api: typeof import("../../apps/web/app/api/developers/route");
let setup: typeof import("../../apps/web/app/api/auth/setup-password/route");
let mainId: string;
let mainPath: string;
let ordinaryId: string;
let newPath: string;
let targetId: string;
let grantedId: string;
const token = (path: string) => path.split("#token=")[1];
const req = (body: unknown, path = "developers", origin = "http://localhost", method = "POST") => new Request(`http://localhost/api/${path}`, { method, headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PGLITE_DATA_DIR", "memory://"); delete process.env.DATABASE_URL;
  delete process.env.CLIENTFLOW_CLASSROOM_DEMO; delete process.env.CLIENTFLOW_DEMO_EXPIRES_AT;
  db = await import("../../packages/db/src/index");
  auth = await import("../../packages/auth/src/index");
  admin = await import("../../packages/domain/src/developer-accounts");
  bootstrap = await import("../../packages/auth/src/developer-bootstrap");
  api = await import("../../apps/web/app/api/developers/route");
  setup = await import("../../apps/web/app/api/auth/setup-password/route");
  const { hashPassword } = await import("../../packages/auth/src/password");
  ordinaryId = (await db.prisma.user.create({ data: { email: "ordinary@private.test", isDeveloper: true, passwordHash: await hashPassword(password) } })).id;
}, 30_000);
afterAll(async () => { vi.unstubAllEnvs(); delete process.env.CLIENTFLOW_CLASSROOM_DEMO; delete process.env.CLIENTFLOW_DEMO_EXPIRES_AT; await db?.prisma.$disconnect(); });

describe.sequential("private main developer and expiring classroom", () => {
  it("bootstraps one pending private main and enforces singleton/role constraints", async () => {
    await expect(bootstrap.bootstrapMainDeveloper("developer@clientflow.test", "Shared")).rejects.toThrow();
    await db.prisma.user.create({ data: { email: "existing-owner@private.test" } });
    await expect(bootstrap.bootstrapMainDeveloper("existing-owner@private.test", "Owner")).rejects.toThrow();
    const result = await bootstrap.bootstrapMainDeveloper(" Main@Private.test ", "Main developer");
    mainId = result.userId; mainPath = result.setupPath!;
    expect(mainPath).toMatch(/^\/setup-password#token=[A-Za-z0-9_-]{43}$/);
    expect(await db.prisma.user.findUnique({ where: { id: mainId } })).toMatchObject({ isDeveloper: true, isMainDeveloper: true, mustChangePassword: true, passwordHash: null });
    await expect(bootstrap.bootstrapMainDeveloper("second@private.test", "Second")).rejects.toThrow();
    await expect(db.prisma.user.create({ data: { isMainDeveloper: true, isDeveloper: true } })).rejects.toBeDefined();
    await expect(db.prisma.user.create({ data: { isMainDeveloper: true, isDeveloper: false } })).rejects.toBeDefined();
    expect(await db.prisma.developerAccountEvent.count({ where: { action: "MAIN_BOOTSTRAP" } })).toBe(1);
    await expect(admin.listDeveloperAccounts(mainId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("activates the main once using a secure production cookie and developer destination", async () => {
    const oldPath = mainPath;
    mainPath = (await bootstrap.bootstrapMainDeveloper("main@private.test", "Main developer")).setupPath!;
    expect((await setup.POST(req({ token: token(oldPath), password, confirmation: password }, "auth/setup-password"))).status).toBe(401);
    const response = await setup.POST(req({ token: token(mainPath), password, confirmation: password }, "auth/setup-password"));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ redirectTo: "/" });
    expect(context.cookie).toMatchObject({ secure: true, httpOnly: true, sameSite: "lax" });
    expect(await auth.currentUserId()).toBe(mainId);
    expect(await admin.canManageDevelopers(mainId)).toBe(true);
    const before = await db.prisma.user.findUniqueOrThrow({ where: { id: mainId } });
    expect((await bootstrap.bootstrapMainDeveloper("main@private.test", "Main developer")).setupPath).toBeNull();
    expect((await db.prisma.user.findUniqueOrThrow({ where: { id: mainId } })).passwordHash).toBe(before.passwordHash);
    expect((await setup.POST(req({ token: token(mainPath), password, confirmation: password }, "auth/setup-password"))).status).toBe(401);
  });
  it("refuses ordinary, owner, signed-out and shared-test administration", async () => {
    const { hashPassword } = await import("../../packages/auth/src/password");
    await db.prisma.user.create({ data: { id: "local-test-developer", email: "developer@clientflow.test", isDeveloper: true, passwordHash: await hashPassword("Clientflow-test-2026!") } });
    const owner = await db.prisma.user.create({ data: { email: "owner@private.test" } });
    for (const id of [ordinaryId, owner.id, "local-test-developer", "unknown"]) {
      await expect(admin.createDeveloperAccount(id, { name: "Unauthorized", email: "never@private.test" })).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(admin.listDeveloperAccounts(id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    context.values.clear(); expect((await api.GET()).status).toBe(401);
    await auth.startSession(await auth.authenticate("ordinary@private.test", password, "developer"));
    expect((await api.GET()).status).toBe(404);
    expect((await api.POST(req({ name: "No", email: "never@private.test" }))).status).toBe(404);
    await auth.startSession(await auth.authenticate("main@private.test", password, "developer"));
  });
  it("creates a pending developer with only main grants and an event, never client roles", async () => {
    const business = { name: "Synthetic business", email: "business@demo.test", phone_number: "2125550199", business_type: "OTHER" as const, websiteTemplate: "CONTACT" as const };
    grantedId = (await db.prisma.business.create({ data: { ...business, developerAccess: { create: { developerId: mainId } } } })).id;
    const foreign = await db.prisma.business.create({ data: { ...business, name: "Foreign", email: "foreign@demo.test", developerAccess: { create: { developerId: ordinaryId } } } });
    expect((await api.POST(req({ name: "Bad", email: "bad@demo.test", isMainDeveloper: true }))).status).toBe(400);
    expect((await api.POST(req({ name: "Bad", email: "bad@demo.test" }, "developers", "https://foreign.test"))).status).toBe(403);
    const response = await api.POST(req({ name: "Teammate", email: " Teammate@Private.test " }));
    expect(response.status).toBe(201);
    const receipt = await response.json(); targetId = receipt.id; newPath = receipt.setupPath;
    const stored = await db.prisma.user.findUniqueOrThrow({ where: { id: targetId } });
    expect(stored).toMatchObject({ isDeveloper: true, isMainDeveloper: false, mustChangePassword: true, passwordHash: null });
    expect(stored.setupTokenHash).not.toBe(token(newPath));
    expect(await db.prisma.developerBusinessAccess.findMany({ where: { developerId: targetId }, select: { businessId: true } })).toEqual([{ businessId: grantedId }]);
    expect(await db.prisma.developerBusinessAccess.count({ where: { developerId: targetId, businessId: foreign.id } })).toBe(0);
    expect(await db.prisma.employee.count({ where: { user_id: targetId } })).toBe(0);
    expect(await db.prisma.developerAccountEvent.findFirst({ where: { targetId } })).toMatchObject({ actorId: mainId, action: "CREATED" });
    const listing = await (await api.GET()).json();
    expect(JSON.stringify(listing)).not.toMatch(/setupTokenHash|passwordHash|setupPath|local-test-developer/);
    expect((await api.POST(req({ name: "Duplicate", email: "teammate@private.test" }))).status).toBe(409);
    expect((await db.prisma.user.findUniqueOrThrow({ where: { id: targetId } })).setupTokenHash).toBe(stored.setupTokenHash);
  });
  it("regenerates pending links, rejects old claims and preserves active credentials", async () => {
    await db.prisma.user.update({ where: { id: targetId }, data: { temporaryExpiresAt: new Date(Date.now() - 1000) } });
    expect((await setup.POST(req({ token: token(newPath), password, confirmation: password }, "auth/setup-password"))).status).toBe(401);
    const receipt = await admin.regenerateDeveloperSetup(mainId, targetId);
    expect((await setup.POST(req({ token: token(newPath), password, confirmation: password }, "auth/setup-password"))).status).toBe(401);
    const response = await setup.POST(req({ token: token(receipt.setupPath), password, confirmation: password }, "auth/setup-password"));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ redirectTo: "/" });
    expect(await auth.currentUserId()).toBe(targetId);
    expect((await api.GET()).status).toBe(404);
    await expect(admin.regenerateDeveloperSetup(mainId, targetId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.prisma.developerAccountEvent.count({ where: { targetId, action: "SETUP_REGENERATED" } })).toBe(1);
    await auth.startSession(await auth.authenticate("main@private.test", password, "developer"));
  });
  it("rolls back account and grants when the final event cannot be written", async () => {
    await db.prisma.$executeRawUnsafe(`CREATE FUNCTION reject_account_event() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'test event failure'; END; $$ LANGUAGE plpgsql`);
    await db.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_account_event BEFORE INSERT ON "DeveloperAccountEvent" FOR EACH ROW EXECUTE FUNCTION reject_account_event()`);
    try {
      await expect(admin.createDeveloperAccount(mainId, { name: "Rollback", email: "rollback@private.test" })).rejects.toBeDefined();
      expect(await db.prisma.user.findUnique({ where: { email: "rollback@private.test" } })).toBeNull();
    } finally {
      await db.prisma.$executeRawUnsafe(`DROP TRIGGER reject_account_event ON "DeveloperAccountEvent"`);
      await db.prisma.$executeRawUnsafe(`DROP FUNCTION reject_account_event()`);
    }
  });
  it("accepts classroom fixture login only under a valid expiring opt-in, without admin", async () => {
    const login = await import("../../apps/web/app/api/auth/login/route");
    expect((await login.POST(req({ email: "developer@clientflow.test", password: "Clientflow-test-2026!", accountType: "developer" }, "auth/login"))).status).toBe(401);
    process.env.CLIENTFLOW_CLASSROOM_DEMO = "1";
    process.env.CLIENTFLOW_DEMO_EXPIRES_AT = new Date(Date.now() + 86400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const response = await login.POST(req({ email: "developer@clientflow.test", password: "Clientflow-test-2026!", accountType: "developer" }, "auth/login"));
    expect(response.status).toBe(200); expect(await auth.currentUserId()).toBe("local-test-developer");
    expect((await api.POST(req({ name: "No", email: "no@private.test" }))).status).toBe(404);
    const ticket = await auth.currentSession();
    expect(ticket!.expires.getTime()).toBeLessThanOrEqual(Date.parse(process.env.CLIENTFLOW_DEMO_EXPIRES_AT));
    expect(context.cookie.secure).toBe(true);
  });
  it("permits fictional classroom signup and expires nonfixture sessions too", async () => {
    const signup = await import("../../apps/web/app/api/auth/signup/route");
    const details = { name: "Classroom studio", description: "Fictional signup", business_type: "SALON", first_name: "Casey", last_name: "Demo", owner_email: "casey@classroom.test", email: "hello@classroom.test", phone_number: "2125550199", password, password_confirmation: password, website_plan: "FREE", billing_street: "1 Example St", billing_city: "Example", billing_state: "NY", billing_zip: "10001" };
    const before = await db.prisma.user.count();
    context.values.clear();
    expect((await signup.POST(req({ ...details, owner_email: "real@example.com" }, "auth/signup"))).status).toBe(400);
    expect(await db.prisma.user.count()).toBe(before);
    expect((await signup.POST(req(details, "auth/signup"))).status).toBe(200);
    expect(await db.prisma.user.count()).toBe(before + 1);
    expect(await auth.currentUserId()).toBeTruthy();
    await auth.startSession(await auth.authenticate("ordinary@private.test", password, "developer"));
    expect(await auth.currentUserId()).toBe(ordinaryId);
    const policy = await import("../../packages/auth/src/demo-policy");
    for (const invalid of ["invalid", new Date(Date.now() - 1000).toISOString().replace(/\.\d{3}Z$/, "Z"), new Date(Date.now() + 31 * 86400_000).toISOString().replace(/\.\d{3}Z$/, "Z")]) {
      process.env.CLIENTFLOW_DEMO_EXPIRES_AT = invalid;
      expect(policy.demoAccountsEnabled()).toBe(false);
      expect(await auth.currentSession()).toBeNull();
      await expect(auth.authenticate("main@private.test", password)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
      expect((await signup.POST(req(details, "auth/signup"))).status).toBe(404);
    }
  });
  it("explicitly promotes an existing private developer without changing its password", async () => {
    delete process.env.CLIENTFLOW_CLASSROOM_DEMO; delete process.env.CLIENTFLOW_DEMO_EXPIRES_AT;
    const before = await db.prisma.user.findUniqueOrThrow({ where: { id: ordinaryId } });
    await db.prisma.user.update({ where: { id: mainId }, data: { isMainDeveloper: false } });
    try {
      expect((await bootstrap.bootstrapMainDeveloper("ordinary@private.test", "Existing developer")).setupPath).toBeNull();
      expect((await db.prisma.user.findUniqueOrThrow({ where: { id: ordinaryId } })).passwordHash).toBe(before.passwordHash);
      expect(await db.prisma.session.count({ where: { userId: ordinaryId } })).toBe(0);
    } finally {
      await db.prisma.user.update({ where: { id: ordinaryId }, data: { isMainDeveloper: false } });
      await db.prisma.user.update({ where: { id: mainId }, data: { isMainDeveloper: true } });
    }
  });
});
