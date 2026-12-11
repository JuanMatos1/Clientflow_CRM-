import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { BusinessWebsite } from "../apps/web/components/business-sites/business-website";
import { PublicBookingForm } from "../apps/web/components/business-sites/public-booking-form";
import { bookingTeamLabels } from "../apps/web/components/booking-team-labels";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
const details = { id: "booking-example", name: "Example business", description: "A fictional business", email: "hello@example.test", phone_number: "2125550100", publicAddress: "100 Example Street", openingHours: "Weekdays" };

describe.each(["SALON", "BARBERSHOP"] as const)("%s appointment entry", template => {
  it("puts the actual business booking URL in both navigation and hero", () => {
    const html = renderToStaticMarkup(BusinessWebsite({ site: { ...details, websiteTemplate: template, bookingAvailable: true } }));
    expect(html.match(/href="\/book\/booking-example"/g)).toHaveLength(2);
    expect(html.match(/Book an Appointment/g)).toHaveLength(2);
    expect(html).toContain("site-appointment-button");
    expect(html).toContain('href="#contact"');
  });
  it("opens the booking landing page even before configuration is ready", () => {
    const html = renderToStaticMarkup(BusinessWebsite({ site: { ...details, websiteTemplate: template, bookingAvailable: false } }));
    expect(html.match(/Book an Appointment/g)).toHaveLength(2);
    expect(html).not.toContain('aria-disabled="true"');
    expect(html).toContain("Online booking is not ready yet");
    expect(html).toContain('href="/book/booking-example"');
  });
  it("previews the booking action without navigating away from editing", () => {
    const html = renderToStaticMarkup(BusinessWebsite({ site: { ...details, websiteTemplate: template, bookingAvailable: true }, preview: true }));
    expect(html).toContain("Book an Appointment");
    expect(html).toContain("booking opens on the published website after setup");
    expect(html).not.toContain('href="/book/');
  });
  it("names the public team selector for the business and keeps an any-available choice", () => {
    const label = template === "SALON" ? "Stylist" : "Barber";
    const html = renderToStaticMarkup(createElement(PublicBookingForm, { businessId: details.id, businessName: details.name, services: [], locations: [], staff: [{ id: "team-a", name: "Demo teammate" }], today: "2030-01-01", staffLabel: bookingTeamLabels(template).singular }));
    expect(html).toContain(`${label}<select`);
    expect(html.replace(/<!--.*?-->/g, "")).toContain(`Any available ${label.toLowerCase()}`);
    expect(html).toContain('name="staffId"');
  });
});

it.each(["BAKERY", "CONTACT"] as const)("retains %s booking and contact actions", template => {
  const html = renderToStaticMarkup(BusinessWebsite({ site: { ...details, websiteTemplate: template, bookingAvailable: true } }));
  expect(html).toContain("Book online");
  expect(html).not.toContain("Book an Appointment");
  expect(html).toContain('href="#contact"');
});
