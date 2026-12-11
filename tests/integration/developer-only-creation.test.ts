import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
const context = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => context.values.has(key) ? { value: context.values.get(key) } : undefined, set: (key: string, value: string) => context.values.set(key, value), delete: (key: string) => context.values.delete(key) }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), redirect: (url: string) => { throw Error(`REDIRECT:${url}`); }, notFound: () => { throw Error("NOT_FOUND"); } }));
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
let db: typeof import("../../packages/db/src/index");
let auth: typeof import("../../packages/auth/src/index");
let domain: typeof import("../../packages/domain/src/index");
let signup: typeof import("../../apps/web/app/api/auth/signup/route");
let websites: typeof import("../../apps/web/app/api/owner/websites/route");
const password = "a private account passphrase";
const details = { name: "Restricted creation", description: "No business should be created", business_type: "SALON", email: "hello@creation.test", owner_email: "new@creation.test", first_name: "Demo", last_name: "Owner", phone_number: "2125550100", password, password_confirmation: password, website_plan: "PLUS", website_template: "SALON", billing_street: "100 Private Street", billing_city: "Example", billing_state: "NY", billing_zip: "10001" };
const req = (body: unknown) => new Request("http://localhost/api/auth/signup", { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body) });
const counts = () => Promise.all([db.prisma.user.count(), db.prisma.business.count(), db.prisma.employee.count(), db.prisma.businessBillingAddress.count(), db.prisma.demoSubscription.count(), db.prisma.demoSubscriptionEvent.count(), db.prisma.developerBusinessAccess.count(), db.prisma.workspaceNotification.count()]);
beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("PGLITE_DATA_DIR", "memory://"); delete process.env.DATABASE_URL;
  db = await import("../../packages/db/src/index"); auth = await import("../../packages/auth/src/index"); domain = await import("../../packages/domain/src/index");
  signup = await import("../../apps/web/app/api/auth/signup/route"); websites = await import("../../apps/web/app/api/owner/websites/route");
  const { hashPassword } = await import("../../packages/auth/src/password");
  await db.prisma.user.createMany({ data: [{ id: "creation-owner", email: "owner@creation.test", passwordHash: await hashPassword(password) }, { id: "creation-developer", email: "developer@creation.test", isDeveloper: true, passwordHash: await hashPassword(password) }] });
}, 30_000);
beforeEach(() => context.values.clear());
afterAll(async () => { await db.prisma.$disconnect(); vi.unstubAllEnvs(); });
describe("developer-only website creation", () => {
  it("rejects anonymous self-registration and private creation without side effects", async () => {
    const before = await counts();
    for (const body of [details, { ...details, isDeveloper: true }, {}]) expect((await signup.POST(req(body))).status).toBe(404);
    expect((await websites.POST(req(details))).status).toBe(401);
    expect(await counts()).toEqual(before);
  });
  it("rejects owner API and direct-domain creation while preserving credentials and sessions", async () => {
    await auth.startSession(await auth.authenticate("owner@creation.test", password, "owner"));
    const token = context.values.get(auth.SESSION_COOKIE), before = await counts();
    const owner = await db.prisma.user.findUniqueOrThrow({ where: { id: "creation-owner" } });
    for (const body of [details, { ...details, isDeveloper: true, userId: "creation-developer" }]) {
      expect((await websites.POST(req(body))).status).toBe(404);
      expect((await signup.POST(req(body))).status).toBe(404);
    }
    await expect(domain.createLocalOwnerSignup(details)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(domain.createLocalOwnerWebsite(owner.id, details)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await counts()).toEqual(before);
    expect(await db.prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).toEqual(owner);
    expect(context.values.get(auth.SESSION_COOKIE)).toBe(token);
  });
  it("keeps developer provisioning and one-time owner activation available", async () => {
    const created = await domain.provisionBusiness("creation-developer", { name: "Developer provisioned", business_type: "SALON", email: "hello@provisioned.test", owner_email: "owner@provisioned.test", first_name: "Assigned", last_name: "Owner", phone_number: "2125550100", description: "A developer-created site", website_template: "SALON" }, "link");
    expect(created.business.websiteTemplate).toBe("SALON");
    const activated = await auth.completeOwnerSetup(created.setupPath!.split("#token=")[1], password);
    await auth.startSession(activated);
    expect(activated.redirectTo).toBe("/owner");
    expect((await domain.listOwnerDashboardBusinesses((await auth.currentUserId())!)).map(b => b.id)).toContain(created.business.id);
    await expect(domain.provisionBusiness("creation-owner", { name: "Forbidden", business_type: "OTHER", email: "blocked@example.test", owner_email: "blocked@example.test", first_name: "Blocked", last_name: "Owner", phone_number: "2125550101" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const publicSite = await domain.getPublicWebsite(created.business.id);
    expect(publicSite).not.toHaveProperty("billingAddress"); expect(publicSite).not.toHaveProperty("owner_email");
  });
  it("shows consultation instead of self-creation for anonymous visitors and owners", async () => {
    const page = await import("../../apps/web/app/signup/page");
    for (const signedIn of [false, true]) {
      if (signedIn) await auth.startSession(await auth.authenticate("owner@creation.test", password, "owner"));
      const html = renderToStaticMarkup(await page.default({ searchParams: Promise.resolve({ option: "standard" }) }));
      expect(html).toContain("Request a website"); expect(html).not.toContain('name="password"'); expect(html).not.toContain('name="website_template"');
    }
    await auth.startSession(await auth.authenticate("developer@creation.test", password, "developer"));
    await expect(page.default({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/businesses/new");
  });
  it("keeps retired self-creation closed in production and classroom modes", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("CLIENTFLOW_CLASSROOM_DEMO", "1");
    vi.stubEnv("CLIENTFLOW_DEMO_EXPIRES_AT", new Date(Date.now() + 86400000).toISOString().replace(/\.\d{3}Z$/, "Z"));
    const before = await counts(); expect((await signup.POST(req(details))).status).toBe(404);
    await expect(domain.createLocalOwnerSignup(details)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await counts()).toEqual(before);
  });
});
