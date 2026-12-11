import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoPlan } from "../../packages/domain/src/subscription-access";
type Business = { id: string; name: string; description: string; websiteTemplate: "BARBERSHOP" | "BAKERY" | "SALON" | "CONTACT" | null; demoSubscription: { plan: DemoPlan; status: string; periodEnd: Date | null; periodStart?: Date | null } | null };
const state = vi.hoisted(() => ({ userId: "owner-user" as string | null, developer: false, businesses: [] as Business[], reads: vi.fn(), bookings: vi.fn() }));
vi.mock("../../packages/auth/src/index", () => ({ currentUserId: async () => state.userId }));
vi.mock("../../packages/domain/src/index", () => ({ getUser: async () => ({ isDeveloper: state.developer }), listOwnerDashboardBusinesses: async (...args: unknown[]) => { state.reads(...args); return state.businesses; } }));
vi.mock("../../packages/domain/src/bakery", () => ({ upcomingOwnerAppointments: (...args: unknown[]) => state.bookings(...args) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); }, notFound: () => { throw new Error("NOT_FOUND"); } }));
import OwnerDashboardPage from "../../apps/web/app/owner/page";
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
const render = async (businessId?: string | string[]) => renderToStaticMarkup(await OwnerDashboardPage({ searchParams: Promise.resolve({ businessId }) }));
beforeEach(() => {
  state.userId = "owner-user"; state.developer = false; state.reads.mockReset();
  state.bookings.mockReset().mockResolvedValue([]);
  state.businesses = [{ id: "selected-business", name: "Corner Chair", description: "A local shop", websiteTemplate: "BARBERSHOP", demoSubscription: { plan: "CRM", status: "ACTIVE", periodEnd: new Date(Date.now() + 86400000) } }];
});
describe("business owner dashboard", () => {
  it.each(["BARBERSHOP", "SALON", "BAKERY", "CONTACT"] as const)("opens the selected %s live site separately from its preview", async template => {
    state.businesses[0].websiteTemplate = template;
    state.businesses.push({ ...state.businesses[0], id: "another-business", name: "Another business" });
    const html = await render("another-business");
    const section = html.match(/<section[^>]*aria-labelledby="od-live-website-heading"[^>]*>([\s\S]*?)<\/section>/)![1];
    expect(section).toContain("Live website");
    expect(section).toContain("Another business");
    expect(section).toContain('href="/sites/another-business"');
    expect(section).not.toContain('/sites/selected-business');
    expect(section).toContain('target="_blank"');
    expect(section).toContain('rel="noopener noreferrer"');
    expect(section).toContain("Open live website");
    expect(section).toContain("Opens in a new tab");
    expect(html).toContain('href="/website?businessId=another-business"');
    expect(html).toContain("Preview the design");
  });
  it.each([["BARBERSHOP", "barbers"], ["SALON", "stylists"]] as const)("shows the scoped %s team-management entry", async (template, team) => {
    state.businesses[0].websiteTemplate = template;
    const html = await render();
    expect(html).toContain(`Manage ${team} &amp; availability`);
    expect(html).toContain('href="/calendar/hours?businessId=selected-business"');
  });
  it("uses the actual plan name and exposes support after a previously activated plan is canceled", async () => {
    state.businesses[0].demoSubscription!.status = "CANCELED";
    state.businesses[0].demoSubscription!.periodStart = new Date(Date.now() - 86400000);
    const html = await render();
    expect(html).toContain("Website + standard CRM");
    expect(html).not.toContain("Demo subscription");
    expect(html).not.toContain("Your demo subscription");
    expect(html).toContain("Support inquiries");
    expect(html).toContain('aria-label="Send support inquiry"');
    expect(html).toContain('name="subject"');
    expect(html).toContain('name="message"');
  });
  it("shows a message icon and Subject/Message composer only with an active service", async () => {
    let html = await render();
    expect(html).toContain('aria-label="Message developer"');
    expect(html).toContain('name="subject"');
    expect(html).toContain('name="message"');
    expect(html).not.toContain('title="Request a change"');
    for (const status of ["PENDING", "PAST_DUE", "CANCELED", "EXPIRED"]) {
      state.businesses[0].demoSubscription!.status = status === "EXPIRED" ? "ACTIVE" : status;
      state.businesses[0].demoSubscription!.periodEnd = new Date(Date.now() + (status === "EXPIRED" ? -86400000 : 86400000));
      html = await render();
      expect(html).not.toContain('aria-label="Message developer"');
      expect(html).not.toContain('name="subject"');
    }
  });
  it("renders upcoming booking details and links to their calendar month", async () => {
    state.bookings.mockResolvedValueOnce([{ id: "booking", appointment_date: new Date("2030-01-03T00:00:00Z"), start_time: new Date("2030-01-03T10:00:00Z"), customer: { first_name: "Salon", last_name: "Visitor" }, location: { name: "Main studio" }, appointment_services: [{ service_name_at_booking: "Haircut" }] }]);
    const html = await render();
    expect(state.bookings).toHaveBeenCalledWith("owner-user", "selected-business");
    for (const text of ["Salon", "Visitor", "Haircut", "10:00", "Main studio", "month=2030-01"]) expect(html).toContain(text);
  });
  it("shows bakery tools for a canceled Standard subscription without enabling CRM", async () => {
    state.businesses[0].websiteTemplate = "BAKERY"; state.businesses[0].demoSubscription!.plan = "STANDARD"; state.businesses[0].demoSubscription!.status = "CANCELED";
    const html = await render();
    for (const path of ["/products?", "/orders?", "/orders/settings?"]) expect(html).toContain(`href="${path}businessId=selected-business"`);
    expect(html).not.toContain('href="/calendar?'); expect(state.bookings).not.toHaveBeenCalled();
  });
  it("groups existing tools and keeps every link scoped to the selected owner business", async () => {
    const html = await render();
    expect(state.reads).toHaveBeenCalledExactlyOnceWith("owner-user");
    for (const label of ["Business dashboard", "Website", "Customers", "Scheduling", "Account &amp; support", "Website inquiries", "Customer notes", "Appointment calendar", "Bookable services", "Manage barbers &amp; availability"]) expect(html).toContain(label);
    for (const href of ["/customers?businessId=selected-business", "/calendar?businessId=selected-business", "/subscription?businessId=selected-business", "/businesses/selected-business/website"]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain("Your dashboard is still available");
  });
  it("keeps canceled owners on the dashboard while hiding protected tools", async () => {
    state.businesses[0].demoSubscription!.status = "CANCELED";
    const html = await render();
    expect(html).toContain("Canceled"); expect(html).toContain("Your dashboard is still available");
    expect(html).toContain('href="/website?businessId=selected-business"');
    expect(html).toContain('href="/subscription?businessId=selected-business"');
    expect(html).toContain('href="/businesses/selected-business/website"');
    for (const href of ["/calendar?", "/customers?", "/notes?", "/inquiries?"]) expect(html).not.toContain(`href="${href}`);
  });
  it("shows website-only access for Standard and managed support for Managed", async () => {
    state.businesses[0].demoSubscription!.plan = "STANDARD";
    let html = await render();
    expect(html).toContain("Edit website"); expect(html).not.toContain('href="/calendar?');
    state.businesses[0].demoSubscription!.plan = "MANAGED";
    html = await render(); expect(html).toContain('href="/managed-service?businessId=selected-business"');
  });
  it.each(["PENDING", "ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"])("offers owner editing for every plan in %s state", async status => {
    for (const plan of ["STANDARD", "CRM", "MANAGED"] as const) {
      state.businesses[0].demoSubscription = { plan, status: status === "EXPIRED" ? "ACTIVE" : status, periodEnd: new Date(Date.now() + (status === "EXPIRED" ? -86400000 : 86400000)) };
      const html = await render();
      expect(html).toContain('href="/businesses/selected-business/website"');
      expect(html).toContain("Edit website");
      expect(html).toContain('href="/sites/selected-business"');
      expect(html).not.toContain("Editing and inquiries become available");
    }
  });
  it("preserves legacy access and explains missing website configuration", async () => {
    state.businesses[0].demoSubscription = null; state.businesses[0].websiteTemplate = null;
    const html = await render();
    expect(html).toContain("Legacy access"); expect(html).toContain("Your website is not configured yet");
    expect(html).toContain('href="/calendar?businessId=selected-business"'); expect(html).not.toContain('href="/website?');
    expect(html).toContain("Your live website is not configured yet");
    expect(html).not.toContain('href="/sites/');
  });
  it("selects an authorized business explicitly and rejects foreign or repeated IDs", async () => {
    state.businesses.push({ ...state.businesses[0], id: "second-business", name: "Second business" });
    const html = await render("second-business");
    expect(html).toContain("Choose your business"); expect(html).toContain('href="/calendar?businessId=second-business"');
    expect(html).not.toContain('href="/calendar?businessId=selected-business"');
    await expect(render("foreign-business")).rejects.toThrow("NOT_FOUND");
    await expect(render(["selected-business", "second-business"])).rejects.toThrow("NOT_FOUND");
  });
  it("has an empty state without a business and preserves role boundaries", async () => {
    expect(await render()).not.toContain("Create website");
    state.businesses = []; expect(await render()).toContain("No business workspace is linked");
    expect(await render()).not.toContain("Open live website");
    expect(await render()).not.toContain("Create website");
    state.developer = true; await expect(render()).rejects.toThrow("REDIRECT:/");
    state.userId = null; await expect(render()).rejects.toThrow("REDIRECT:/login");
  });
});
