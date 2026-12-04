import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { BakeryWebsitePreview } from "../../apps/web/components/bakery-website-preview";

const webRequire = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { createElement } = webRequire("react");
const { renderToStaticMarkup } = webRequire("react-dom/server");

describe("bakery owner website preview", () => {
  it("renders the owner's catalog with functional cart and a clearly simulated checkout", () => {
    const markup = renderToStaticMarkup(createElement(BakeryWebsitePreview, { businessId: "demo-bakery", catalog: {
      name: "Demo Bakery",
      deliveryAvailable: true,
      products: [{
        id: "croissant",
        name: "Butter Croissant",
        description: "Flaky and baked fresh.",
        priceCents: 450,
        stock: 8,
        sectionName: "Breakfast",
        imageUrl: "/sample-images/bakery/croissant.svg",
      }],
    } }));

    expect(markup).toContain("Fresh from the bakery");
    expect(markup).toContain("Breakfast");
    expect(markup).toContain("Butter Croissant");
    expect(markup).toContain("$4.50");
    expect(markup).toContain("/sample-images/bakery/croissant.svg");
    expect(markup).toContain("Shopping cart");
    expect(markup).toContain("Add Butter Croissant to cart");
    expect(markup).toContain("Add a product above to try checkout");
    expect(markup).toContain("Demo orders are not saved");
    expect(markup).not.toContain("/sites/");
    expect(markup).not.toContain("disabled=\"\"");
  });
});
