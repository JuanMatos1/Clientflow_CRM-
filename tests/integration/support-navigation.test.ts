import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ developer: false }));
vi.mock("../../packages/auth/src/index", () => ({ currentUserId: async () => "current-user" }));
vi.mock("../../packages/domain/src/queries/users", () => ({ getUser: async () => ({ isDeveloper: state.developer }) }));
vi.mock("../../packages/domain/src/change-inquiries", () => ({
  getChangeInquiry: async () => ({ business: { id: "selected-business", name: "Selected business" } }),
  listChangeInquiryBusinesses: async () => [{ id: "selected-business", name: "Selected business", websiteTemplate: null }],
  listChangeInquiries: async () => ({ inquiries: [] }),
}));
vi.mock("../../apps/web/app/change-requests/[id]/conversation", () => ({ Conversation: () => null }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));

import InquiryPage from "../../apps/web/app/change-requests/[id]/page";
import ChangeRequestsPage from "../../apps/web/app/change-requests/page";
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = require("react-dom/server");
beforeEach(() => { state.developer = false; });

describe("one dashboard and support inbox per role", () => {
  it.each([false, true])("returns directly from a conversation for developer=%s", async developer => {
    state.developer = developer;
    const html = renderToStaticMarkup(await InquiryPage({ params: Promise.resolve({ id: "thread" }), searchParams: Promise.resolve({}) }));
    const dashboard = developer ? "/" : "/owner?businessId=selected-business";
    const inbox = developer ? "/businesses/selected-business/requests" : "/change-requests?businessId=selected-business";
    expect(html).toContain(`href="${dashboard}"`);
    expect(html).toContain("Back to dashboard");
    expect(html).toContain(`href="${inbox}"`);
    expect(html.match(/Back to dashboard/g)).toHaveLength(1);
  });

  it("removes the duplicate developer inquiry list while preserving old links", async () => {
    state.developer = true;
    await expect(ChangeRequestsPage({ searchParams: Promise.resolve({ businessId: "selected-business" }) }))
      .rejects.toThrow("REDIRECT:/businesses/selected-business/requests");
  });

  it("validates the business before redirecting old developer links", async () => {
    state.developer = true;
    await expect(ChangeRequestsPage({ searchParams: Promise.resolve({ businessId: "foreign-business" }) }))
      .rejects.toThrow("NOT_FOUND");
  });

  it("keeps the owner's own inquiry history and direct dashboard link", async () => {
    const html = renderToStaticMarkup(await ChangeRequestsPage({ searchParams: Promise.resolve({ businessId: "selected-business" }) }));
    expect(html).toContain("Your inquiries");
    expect(html).toContain('href="/owner?businessId=selected-business"');
  });
});
