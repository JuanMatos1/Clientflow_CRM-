---
type: feature
---
# Bakery catalog sections and public product cards

## Why

Bakery customers need to browse products by meaningful owner-created categories
instead of seeing one flat list. Owners need to name a section, place products
inside it, and control the order, photo, and price customers see.

## Where it lives

- `apps/web/components/bakery-owner.tsx`: owner product and section editor.
- `apps/web/components/bakery-shop.tsx`: public bakery catalog, section navigation,
  product cards, and cart.
- `apps/web/components/bakery.css`: responsive section and product-card styling.
- `apps/web/app/api/bakery/[businessId]/route.ts`: owner catalog writes.
- `apps/web/app/api/sites/[businessId]/shop/route.ts`: public catalog reads.
- `packages/domain/src/bakery.ts`: section validation and public catalog projection.
- `packages/db/prisma/schema.prisma` and `packages/db/prisma/migrations/`: persisted
  bakery product section names.
- `tests/integration/bakery-orders.test.ts` and `tests/browser/bakery-orders.mjs`:
  section persistence, public grouping, isolation, and browser behavior.

## Behavior

### Owner section management

- Every bakery product belongs to exactly one named section.
- The owner enters a section name when creating or editing a product. A text
  field with existing-section suggestions lets the owner reuse or create a
  section name; it does not require a separate hidden setup step.
- Section names are trimmed, required, case-preserved, limited to 60 characters,
  and stored on each product. Reusing the same exact trimmed name groups those
  products together.
- Existing products with no section are assigned to `Miscellaneous` by the
  append-only migration.
- The owner can change a product's section through the product edit form. Moving
  the last product out of a section removes that section from the public catalog;
  no separate section record or orphaned section remains.
- Products remain orderable by display order within their section. Section
  ordering follows the first product display order for that section; the public
  catalog uses a stable section-name tie-breaker.

### Public catalog

- The public shop presents active products grouped under their section headings.
- The public shop uses a polished storefront presentation with warm bakery
  colors, a compact section tab bar, image-first product cards, a visible
  shopping-cart panel, and responsive 390px behavior.
- Section names are displayed as headings or section tabs, with one active
  section visible at a time where space is limited. An unclassified
  `Miscellaneous` section is shown only when it contains active products.
- Each product form starts without a preset section name and requires the owner
  to enter a name. Existing section names remain available as suggestions.
- Owners can upload a small JPG, PNG, or WebP product picture directly from the
  product form. The preview and public card use a fixed 160 × 160 px cover
  crop; invalid or oversized files are rejected. Direct product photos remain
  separate from the website photo allowance.
- Each public product card shows photo, name, description, price, and availability.
- The existing photo, stock, cart, delivery, checkout, and order-tracking behavior
  remains unchanged. Product records expose only public fields; section names do
  not expose owner or private data.
- Public section and product changes remain live immediately after the existing
  owner save succeeds, subject to the existing bakery catalog rules.

### Validation and access

- Signed-out owner access continues to redirect or return 401.
- Foreign, staff, and activation-only users cannot save sections or products.
- Unknown businesses and unauthorized product updates return 404.
- Invalid section names, duplicate exact section names in a request, forged
  business IDs, and invalid product fields return the existing validation or
  404 envelopes.
- The public shop returns 404 for unrecognized or non-bakery businesses.

## Examples

| State / input | Behavior |
|---|---|
| Owner creates `Breakfast` and adds pancakes to it | Public shop creates the Breakfast heading and shows the pancake card |
| Owner adds croissants and coffee to `Breakfast` | All three products appear under one Breakfast section |
| Owner types `  Breakfast  ` for a new product | It is trimmed and grouped with `Breakfast` |
| Owner names a section `Desserts` and moves the last Breakfast product to it | Breakfast disappears; the product appears under Desserts |
| Active catalog contains 2 Breakfast products and 1 Cakes product | Sections use the owner's display order, and each card shows photo, name, description, and price |
| Existing bakery product has no section | Migration assigns `Miscellaneous`; public cards appear under Miscellaneous |
| Staff user saves a section name | Request returns 404 and no product or section changes |

## Verify

- Run `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- Integration tests cover create/edit/move, exact-name trimming, legacy
  `Miscellaneous`, public grouping, inactive-product exclusion, and owner isolation.
- Browser tests verify owner entry of a new section, assignment of multiple
  products, public headings, card photo/name/price rendering, and no private data.
- With the development app running, create `Breakfast`, add at least two
  products, upload/publish a photo for each, open `/sites/<businessId>/shop`,
  and verify the section heading and cards.

## Constraints & decisions

- Section membership is a property of each bakery product; there is no separate
  section entity in this feature. This keeps ordering and migrations additive
  and avoids introducing section CRUD unrelated to product management.
- Section names are not case-normalized. `Breakfast` and `breakfast` are distinct
  names because the owner chooses the customer-facing spelling.
- The existing published-photo selector remains the photo source. This feature
  does not add direct uploads to the product form or bypass the photo allowance,
  but owner photo placement is already available in Edit website.
- The public shop is the menu/catalog surface. The main public bakery website
  may continue to expose the existing BusinessWebsite sections plus a Shop link.

## Out of scope

- Drag-and-drop section ordering, section descriptions, section banners, and
  dedicated section photos are handled only if a later spec is approved.
- Availability calendars and per-product preparation variants remain outside the
  bakery catalog spec.
- Checkout tax calculation and real payment processing remain excluded by the
  existing bakery showcase behavior.
