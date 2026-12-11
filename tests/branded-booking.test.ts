import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { BookingLayout } from "../apps/web/components/business-sites/booking-layout";
import { PublicBookingForm } from "../apps/web/components/business-sites/public-booking-form";
import { defaultWebsiteContent } from "../packages/domain/src/website-content";

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
const site = { id: "branded-example", name: "Example studio", description: "Fictional business", email: "hello@example.test", phone_number: "+12125550100", publicAddress: "100 Example Street", openingHours: "Weekdays" };

describe("branded public appointment pages", () => {
  it.each([["SALON", "#FAF6F0", "#85594D"], ["BARBERSHOP", "#151C1B", "#D3AD73"], ["BAKERY", "#FBF5E9", "#88451E"], ["CONTACT", "#F5F5EB", "#3E5945"]] as const)("uses the %s website palette and public business details", (template, page, button) => {
    const html = renderToStaticMarkup(BookingLayout({ site: { ...site, websiteTemplate: template }, children: "Booking choices" }));
    expect(html).toContain(`booking-theme-${template.toLowerCase()}`);
    expect(html).toContain(`--booking-page:${page}`);
    expect(html).toContain(`--booking-button:${button}`);
    expect(html).toContain("Example studio");
    expect(html).toContain("100 Example Street");
    expect(html).toContain('href="/sites/branded-example"');
    expect(html).toContain('href="tel:+12125550100"');
    expect(html).toContain('href="mailto:hello@example.test"');
    expect(html).toContain("Booking choices");
  });

  it("reflects saved custom colors, font, and text size without changing other templates", () => {
    const content = defaultWebsiteContent("SALON");
    content.colors = { page: "#FFEECC", section: "#FFFFFF", heading: "#443322", body: "#554433", button: "#223344", buttonText: "#FFFFFF", link: "#332211" };
    content.fontFamily = "SERIF"; content.textScale = "LARGE";
    const html = renderToStaticMarkup(BookingLayout({ site: { ...site, websiteTemplate: "SALON", websiteContent: content }, children: null }));
    for (const [key, color] of Object.entries(content.colors)) expect(html).toContain(`--booking-${key}:${color}`);
    expect(html).toContain("Georgia"); expect(html).toContain("--booking-scale:1.1");
    const other = renderToStaticMarkup(BookingLayout({ site: { ...site, websiteTemplate: "CONTACT" }, children: null }));
    expect(other).not.toContain("#FFEECC");
  });

  it("keeps semantic fields and existing request names in the styled form", () => {
    const html = renderToStaticMarkup(createElement(PublicBookingForm, { businessId: site.id, businessName: site.name, services: [{ id: "service", name: "Haircut", description: "", duration_minutes: 30 }], locations: [{ id: "location", name: "Studio", address: "100 Example Street" }], staff: [{ id: "stylist", name: "Demo stylist" }], staffLabel: "Stylist", today: "2030-01-01" }));
    expect(html).toContain('aria-label="Appointment booking"');
    expect(html).toContain("Your appointment"); expect(html).toContain("Your details");
    for (const name of ["serviceId", "locationId", "staffId", "date", "startTime", "firstName", "lastName", "email", "phone", "website"]) expect(html).toContain(`name="${name}"`);
    expect(html).toContain("Haircut (30 min)"); expect(html).toContain("Book appointment");
    expect(html).toContain('class="booking-submit"'); expect(html).toContain("disabled");
  });
});
