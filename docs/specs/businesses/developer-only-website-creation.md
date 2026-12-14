---
type: feature
---
# Developers create websites and owners manage assigned businesses

## Why

Developers control which client websites are created and which owner receives
access. Owners manage their assigned business without creating new websites.

## Where it lives

- `apps/web/app/owner/`: populated and empty owner dashboards.
- `apps/web/app/signup/`, login signup links, and
  `apps/web/app/api/auth/signup/`: explicit anonymous demo signup exception.
- `apps/web/app/api/owner/websites/` and
  `packages/domain/src/owner-signup.ts`: retired self-creation boundaries.
- `apps/web/app/businesses/new/` and existing provisioning domain functions:
  authenticated developer creation and owner activation.
- Auth, hosted classroom, and owner signup specifications: revised role contract.

## Behavior

Owners see no Create website action, including when their account has no linked
business. Existing website editing, team scheduling, and business selection
remain available according to their current memberships and subscriptions.

Only an authenticated developer can create a website through existing client
provisioning. Anonymous demo signup is an explicit exception under
[signup restoration](signup-options-restoration.md) and ADR-0026. Owner creation endpoints and domain functions
reject creation, including valid bodies and forged role fields, with no writes.
Signed-out private creation requests return 401; signed-in unauthorized or
retired creation routes return 404 using the existing error envelope.

Direct signup links offer anonymous standard signup alongside consultation,
which creates no business or owner account. Existing owners see consultation
only. A developer reaching signup goes to
developer provisioning. Existing accounts, website content, memberships,
subscriptions, and records are preserved.

## Examples

| Input / state | Behavior |
| --- | --- |
| Developer creates a client website | Website, owner access, and existing transactional records are created through provisioning |
| Owner opens their dashboard | No website-creation button; assigned business tools remain |
| Owner posts valid website details directly | 404 and no creation side effects |
| Anonymous visitor posts valid standard signup in permitted demo mode | Atomic owner and business creation; simulated checkout |
| Visitor opens an old signup link | Standard signup and tailored consultation choices |

## Verify

Run pnpm test, pnpm typecheck, and pnpm build. Check populated/empty owner pages
and direct API/domain calls. Assert rejected calls preserve relevant database
counts, credentials, and existing memberships. Verify developer provisioning
and owner activation still work and consultation requests create no websites.

## Constraints & decisions

[ADR-0025](../../adr/0025-developer-only-website-creation.md), with the explicit
signup exception in [ADR-0026](../../adr/0026-restore-demo-signup-options.md),
defines creation authority. Enforce roles server-side, retain tenant scoping
and atomic history, and add no dependencies or migrations.

## Out of scope

Removing existing websites, changing editing rights, deleting accounts, altering
plans or Azure resources, and adding staff credentials. Appointment entry behavior
is governed by [salon and barbershop booking](../appointments/salon-barbershop-booking.md).
