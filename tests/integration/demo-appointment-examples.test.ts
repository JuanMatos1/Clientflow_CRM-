import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
vi.mock("next/navigation", () => ({ notFound: () => { throw Error("NOT_FOUND"); } }));
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
let db: typeof import("../../packages/db/src/index");
let domain: typeof import("../../packages/domain/src/index");
beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("PGLITE_DATA_DIR", "memory://"); delete process.env.DATABASE_URL;
  db = await import("../../packages/db/src/index"); domain = await import("../../packages/domain/src/index");
}, 30_000);
afterAll(async () => { await db.prisma.$disconnect(); vi.unstubAllEnvs(); });
describe.sequential("ready-to-book fictional appointment examples", () => {
  it("initializes both examples from developer login with real slots and no customer appointments", async () => {
    await domain.ensureLocalTestAccounts("developer@clientflow.test");
    const date = new Date(Date.now() + 7 * 86400000); while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1);
    for (const [kind, label] of [["salon", "Demo stylist"], ["barbershop", "Demo barber"]]) {
      const id = `local-website-example-${kind}`, options = await domain.getPublicBookingOptions(id);
      expect(await domain.isPublicBookingReady(id)).toBe(true);
      expect(options!.bookingStaff).toMatchObject([{ name: label }]); expect(options!.services).toMatchObject([{ name: "Demo haircut", duration_minutes: 30 }]);
      const times = await domain.getPublicBookingAvailability(id, date.toISOString().slice(0, 10), options!.services[0].id, options!.locations[0].id, options!.bookingStaff[0].id);
      expect(times).toContain("09:00");
    }
    expect(await db.prisma.appointment.count()).toBe(0);
  });
  it("preserves owner changes and does not reset deactivated or removed setup", async () => {
    const id = "local-website-example-salon";
    await db.prisma.bookingStaff.updateMany({ where: { businessId: id }, data: { name: "Owner chosen name", isActive: false } });
    await db.prisma.businessHoursInterval.deleteMany({ where: { businessId: id } });
    const before = await Promise.all([db.prisma.location.count(), db.prisma.service.count(), db.prisma.bookingStaff.count()]);
    await domain.ensureLocalTestAccounts("salon@clientflow.test");
    expect(await db.prisma.businessHoursInterval.count({ where: { businessId: id } })).toBe(0);
    expect(await db.prisma.bookingStaff.findFirst({ where: { businessId: id } })).toMatchObject({ name: "Owner chosen name", isActive: false });
    expect(await Promise.all([db.prisma.location.count(), db.prisma.service.count(), db.prisma.bookingStaff.count()])).toEqual(before);
  });
  it("opens a contact fallback for unready or plan-ineligible published websites", async () => {
    const page = (await import("../../apps/web/app/book/[businessId]/page")).default;
    const id = "local-website-example-salon";
    let html = renderToStaticMarkup(await page({ params: Promise.resolve({ businessId: id }) }));
    expect(html).toContain("Online booking is not available yet"); expect(html).toContain("mailto:"); expect(html).not.toContain('name="serviceId"');
    await db.prisma.demoSubscription.update({ where: { businessId: "local-website-example-barbershop" }, data: { status: "CANCELED" } });
    html = renderToStaticMarkup(await page({ params: Promise.resolve({ businessId: "local-website-example-barbershop" }) }));
    expect(html).toContain("Online booking is not available yet"); expect(html).not.toContain("CANCELED");
    await expect(page({ params: Promise.resolve({ businessId: "unknown" }) })).rejects.toThrow("NOT_FOUND");
  });
  it("does not enable fixture creation in ordinary production", async () => {
    vi.stubEnv("NODE_ENV", "production"); delete process.env.CLIENTFLOW_CLASSROOM_DEMO;
    const before = await db.prisma.business.count(); await domain.ensureLocalTestAccounts("developer@clientflow.test");
    expect(await db.prisma.business.count()).toBe(before);
  });
});
