---
type: feature
---
# Salon and barbershop visitors find appointments and owners manage their teams

## Why

Salon and barbershop visitors need an obvious way to book an appointment and
choose an available time. Owners need clearly named controls for adding their
barbers or stylists and managing when each person can be booked.

## Where it lives

- `apps/web/components/business-sites/business-website.tsx` and its styles:
  prominent public booking actions for Salon and Barbershop templates.
- `apps/web/app/book/[businessId]/` and
  `apps/web/components/business-sites/public-booking-form.tsx`: customer choices,
  available times, submission, and confirmation.
- `apps/web/app/owner/page.tsx`: direct, business-specific team and booking tools.
- `apps/web/app/calendar/hours/`: opening hours, team names, and availability.
- `apps/web/components/booking-setup.tsx`: missing setup guidance.
- `packages/domain/src/booking.ts` and existing public website projections:
  authorized scheduling and public booking eligibility.
- `docs/specs/appointments/customer-booking.md` and
  `docs/specs/businesses/website-templates.md`: existing booking contracts.

## Behavior

For Salon and Barbershop websites, a high-contrast **Book an Appointment** action
appears in the first visible section on desktop and mobile and in the website's
navigation. Visitors can identify and reach it using the keyboard. It remains
distinct from the contact form and uses the business's own booking URL.

On a published Salon or Barbershop site, the action is an enabled link to that
business's public booking page. With valid setup and CRM access, that page offers
real appointment choices. If setup or access is unavailable, the page explains
that online booking is not ready and offers the business's public contact
details and website link. Unknown or unpublished businesses still return 404.
No unavailable time can be booked and no private plan or owner details appear.
Editor previews identify the action without leaving editing or submitting bookings.

The fixed fictional Salon and Barbershop demo examples receive a clearly labeled
demo location, a 30-minute demo haircut service, weekday 09:00-17:00 opening
hours, and one Demo stylist or Demo barber with matching availability when all
their booking configuration is initially empty. This initialization is restricted
to the known synthetic examples in active local/classroom demo mode. Existing
configuration, removed/deactivated records, appointments, and real client sites
are preserved. Owners can add or change their demo team and schedule normally.

Customers choose a service, location, date, and available appointment time.
Configured team members are labeled **Barber** for Barbershop and **Stylist** for
Salon, with the existing **Any available** choice. Only active names and actual
available slots are offered. When no named staff are configured, the existing
shared business schedule remains supported. The form clearly indicates that
times are business-local and shows loading, no-slots, validation, conflict,
pending, and successful-confirmation states.

The owner's Scheduling section has a prominent **Manage barbers & availability**
or **Manage stylists & availability** link for the selected business, alongside
services, locations, and appointment calendar tools. Setup guidance identifies
missing opening hours, services, and locations and links directly to each control.

The team page uses **Barbers / Add barber** or **Stylists / Add stylist** labels.
Owners add and rename team members, deactivate or reactivate them, and add or
remove recurring weekday availability intervals. Owners also manage opening
hours, including split shifts. Staff availability must fit within business hours;
invalid or overlapping intervals show a useful error. Successful writes produce
clear feedback, and submitted forms show their pending state.

Team records are schedulable display profiles. They do not create login accounts
or grant CRM access. Deactivation preserves appointments and removes the person
from future public choices. Existing appointments, customer records, website
content, and other template behavior remain intact.

Every private read and write verifies the signed-in owner's active membership
and existing plan entitlement for that business. Signed-out private pages go to
login; foreign or unknown business/team IDs return 404. Public responses expose
only booking choices. The existing atomic slot check prevents double bookings
and prevents a client from bypassing staff hours or supplying foreign IDs.

The public appointment page follows the saved website identity and responsive
form layout in [branded public booking](branded-public-booking.md).

## Examples

| State / input | Observable behavior |
| --- | --- |
| Visitor opens a configured Salon website | Clearly visible Book an Appointment opens that salon's booking flow |
| Barbershop owner adds Jordan with Tuesday 09:00-12:00 availability | Jordan appears as a barber; only fitting Tuesday slots are offered |
| Salon owner adds Avery and edits recurring hours | Avery appears as a stylist with the saved availability after reload |
| Customer selects an already-reserved time | An unavailable-slot response appears; no duplicate appointment is saved |
| Owner deactivates a team member | Existing appointments remain; new public choices exclude that person |
| Website has no active service or opening hours | Booking action opens an unavailable-booking page with contact options; owner setup guidance remains available |
| Fresh fictional Salon or Barbershop example | Idempotent demo configuration provides real available slots without creating customer appointments |
| Owner submits another business's staff ID | 404; no foreign data changes |

## Verify

Run `pnpm test`, `pnpm typecheck`, and `pnpm build`. Add focused regression checks
for both template CTAs, unavailable states, template-specific team labels and
owner links. Retain real booking tests for interval validation, scoped access,
deactivation, transactional booking, and concurrent overlap rejection.

Run `INQUIRY_TEST_DISPOSABLE=true pnpm exec node
tests/http/salon-barbershop-booking.mjs` against the isolated database preview on
localhost:3100. This submits actual owner forms and public bookings for both
templates, checks persisted availability, save receipts, double-booking rejection,
foreign-business denial, and deactivation. It refuses other destinations.

On a disposable local instance, for both Salon and Barbershop: configure a
location, service, opening hours, two named team members and different weekly
availability; reload and verify persistence. Open the public website on desktop
and mobile and complete a fictional booking using only the keyboard. Confirm
the chosen service/person/time appears in that business's owner calendar and
the slot is no longer available. Test no-slots, invalid hours, a deactivated
person, a foreign owner, an unavailable plan, and missing setup. Check that
Bakery and Contact retain their existing appearance and actions.

## Constraints & decisions

Reuse the scheduling and booking contract in
[customer booking](customer-booking.md), including 30-minute start boundaries,
service duration, business-local times, immediate confirmation, same-origin
protection, rate limits, tenant scoping, and atomic overlap checks. No new
dependency, authentication role, or schema change is planned. Real businesses
receive no fabricated staff or availability; owners supply their configuration.
This increment is implemented and reviewed locally before any Azure rollout.

## Out of scope

Staff login accounts, payroll, staff-specific service qualifications, time off,
payments or deposits, customer accounts, cancellation/rescheduling, reminders,
time-zone conversion, and changes to Bakery or Contact. Existing booking limits
remain governed by [customer booking](customer-booking.md).
