---
type: feature
---
# Owners request websites and manage developer-assigned businesses

## Why

Developers create client websites and provision owner access. Owners manage
existing assigned businesses and can request a website or changes from the
Clientflow team without creating additional websites themselves.

## Where it lives

- apps/web/app/signup/ and request-custom-crm/: request-only consultation.
- apps/web/app/owner/: assigned business dashboard and tools.
- apps/web/app/businesses/new/: developer provisioning.
- apps/web/app/api/auth/signup/ and api/owner/websites/: retired creation APIs.
- packages/domain/src/owner-signup.ts: fail-closed compatibility exports.
- Existing website editor, subscriptions, and owner membership contracts.

## Behavior

Only authenticated developers create websites and provision owner activation.
Owners see no Create website action on populated or empty dashboards. Their
existing memberships, website editing, scheduling, plans, and data remain intact.

The signup URL offers a consultation request in local/active classroom mode.
It contains no self-registration or website-creation form. Developers entering
that URL continue to client provisioning. Requests use the existing callback
validation and create no owner account or website.

Standard signup POSTs return 404. The retired owner-websites API returns 401 to
signed-out callers and 404 to signed-in callers. Both domain creation functions
reject direct calls with NOT_FOUND, including forged identity fields. Rejections
write no business, account, membership, subscription, grant, notification, or event.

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
| Visitor opens signup | Consultation request only |
| Developer opens signup | Redirect to client provisioning |

## Verify

Run pnpm test, pnpm typecheck, and pnpm build. Exercise anonymous and owner
creation rejection through HTTP and direct domain calls, including forged roles.
Check unchanged database counts, credentials, sessions, and memberships. Verify
developer provisioning, owner activation, and populated/empty owner pages.

## Constraints & decisions

[ADR-0025](../../adr/0025-developer-only-website-creation.md) supersedes the earlier
self-creation permissions. [Developer-only creation](developer-only-website-creation.md)
is the current creation contract. [Tailored requests](custom-website-signup.md)
own consultation behavior. Existing owners retain management access.

## Out of scope

Deleting websites/accounts, changing existing plans or editing rights, automatic
email delivery, real billing, and staff credentials.
