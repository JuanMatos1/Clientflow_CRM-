---
type: feature
---
# Appointment booking carries the business website's visual identity

## Why

The customer moves from a styled business website into a generic booking form.
A cohesive, polished booking page makes that transition clear and keeps the
business identity visible while customers choose their appointment.

## Where it lives

- `apps/web/app/book/[businessId]/page.tsx`: public booking layout and fallback.
- `apps/web/components/business-sites/public-booking-form.tsx`: booking sections.
- `apps/web/components/business-sites/`: shared theme presentation and booking styles.
- `packages/domain/src/website-colors.ts` and `website-content.ts`: existing
  public theme values, without changing their contracts.
- `tests/`: rendered theme and booking regression checks.

## Behavior

Every published business's booking page uses its saved website template,
supported font choice, text scale, and configured public colors. Template
defaults apply when customization is absent. Salon uses warm ivory and rose
brown; Barbershop uses charcoal and gold; Bakery uses cream and warm brown;
Contact uses its restrained green palette. Existing customer websites retain
their current appearance.

A branded header identifies the business and offers a clear back-to-website
link. An editorial introduction and compact business-information panel frame
the form. On wider screens, supporting details sit beside the booking card;
on mobile, the layout becomes one column without horizontal overflow.

The form has two clearly labeled sections: **Your appointment** and **Your
details**. Consistent spacing, deliberate typography, themed controls, visible
focus states, and a prominent **Book appointment** button replace the generic
CRM styling. Native labeled service, location, person, date, and time controls
remain keyboard-accessible. Numbered section markers describe form groups,
not a multi-page wizard. Public service durations, address, and business
contact details may support the layout; invented ratings, prices, urgency,
testimonials, or guarantees do not appear.

The same styling applies to loading, no-slots, validation, conflict, submitting,
confirmation, and unavailable-booking states. Feedback remains legible and
programmatically announced. Missing setup offers the existing public contact
fallback. Unknown or unpublished businesses return 404.

The existing booking flow, eligibility, selected-person availability, time
semantics, request fields, validation, rate limits, tenant isolation, and atomic
double-booking protection remain unchanged. Styling does not enable booking on
an ineligible plan or initialize new business data.

## Examples

| State / input | Observable behavior |
| --- | --- |
| Customer opens the Salon booking page | Warm branded layout with appointment and contact sections |
| Customer opens Barbershop booking | Dark and gold treatment with the Barber selector |
| Bakery or Contact has booking enabled | The same polished form follows that website's own theme |
| Owner has customized public colors and font | Booking reflects the saved supported customization |
| Setup is incomplete | Branded unavailable-booking panel offers public contact options |
| Customer chooses an already reserved time | Existing conflict feedback appears without a duplicate appointment |

## Verify

Run `pnpm test`, `pnpm typecheck`, and `pnpm build`. Check all four template
themes, supported customization, public-only business information, semantic
form labels and status messages, and missing setup. Retain actual booking and
conflict tests. Repeat the disposable Salon/Barbershop HTTP booking drill after
markup changes. Check local rendered booking pages for each template. When
browser tools are available, inspect desktop and narrow mobile layouts and
complete a booking using the keyboard; report unavailable visual checks.

## Constraints & decisions

Reuse the existing validated public website projection and theme resolution.
Keep styles scoped to the booking page and avoid changing global CRM controls.
No new dependency, external font request, image generation, migration, or
booking API change is needed. Implement locally before any Azure rollout.

## Out of scope

Redesigning business homepages, Bakery checkout/tracking, owner dashboards,
staff scheduling, subscriptions, payments, booking rules, or Azure deployment.
Those remain governed by their existing feature contracts.
