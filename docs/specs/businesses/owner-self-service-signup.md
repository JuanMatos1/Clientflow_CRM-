---
type: feature
---
# Visitors sign up and owners manage their assigned businesses

## Why

Visitors can choose standard demo signup or tailored consultation. Developers
also create client websites and provision owner access. Owners manage
existing assigned businesses and can request a website or changes from the
Clientflow team without creating additional websites themselves.

## Where it lives

- apps/web/app/signup/ and request-custom-crm/: signup choices and consultation.
- apps/web/app/owner/: assigned business dashboard and tools.
- apps/web/app/businesses/new/: developer provisioning.
- apps/web/app/api/auth/signup/: anonymous demo signup; api/owner/websites/: retired owner creation API.
- packages/domain/src/owner-signup.ts: transactional signup and disabled additional owner creation.
- Existing website editor, subscriptions, and owner membership contracts.

## Behavior

Authenticated developers create websites and provision owner activation.
Anonymous local/active classroom visitors can create their first owner and
website under [signup restoration](signup-options-restoration.md), selecting
one of four templates and three existing simulated subscription plans.
Owners see no Create website action on populated or empty dashboards. Their
existing memberships, website editing, scheduling, plans, and data remain intact.

The signup URL offers standard signup and tailored consultation in local/active
classroom mode. Developers continue to client provisioning; existing owners
see consultation only. Tailored requests use existing callback validation and
create no owner account or website.

Standard signup enforces the strict schema, fictional classroom .test emails,
duplicate-account rejection, same-origin checks, password policy and demo expiry.
It atomically creates the owner, business, membership, pending subscription and
history, grants and notifications, then authenticates and opens checkout. The
retired owner-websites API returns 401 to signed-out callers and 404 to signed-in
callers; its domain function rejects direct creation. Rejections write no data.

Owners continue to choose only businesses authorized by active OWNER membership.
Foreign and unknown resources remain 404. Developer provisioning remains atomic
and uses one-time password setup; matching email alone never claims an account.

Existing billing addresses stay private. Image allowances, plan features, and
checkout remain governed by product photos, demo subscriptions, and managed
service specifications; this change does not reset or alter a subscription.

## Examples

| Input / state | Result |
| --- | --- |
| Owner opens assigned business | Existing management tools; no Create website |
| Owner has no business | Contact-the-developer guidance |
| Owner bypasses UI and posts creation data | 404 and no writes |
| Visitor opens signup in a permitted demo | Standard template/plan signup or tailored consultation |
| Developer opens signup | Redirect to client provisioning |

## Verify

Run pnpm test, pnpm typecheck, and pnpm build. Exercise anonymous and owner
signup and owner creation rejection through HTTP and domain calls, including forged roles.
Check unchanged database counts, credentials, sessions, and memberships. Verify
developer provisioning, owner activation, and populated/empty owner pages.

## Constraints & decisions

[ADR-0026](../../adr/0026-restore-demo-signup-options.md) restores the anonymous
demo signup exception to [developer-only creation](developer-only-website-creation.md).
[Tailored requests](custom-website-signup.md)
own consultation behavior. Existing owners retain management access.

## Out of scope

Deleting websites/accounts, changing existing plans or editing rights, automatic
email delivery, real billing, and staff credentials.
