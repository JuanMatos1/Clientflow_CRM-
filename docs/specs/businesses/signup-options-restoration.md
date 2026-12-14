---
type: feature
---
# Signup offers standard subscription plans and tailored website consultation

## Why

Visitors choose an existing website template and subscription plan, or request
a tailored website and CRM when none of the four templates meets their needs.
This restores the earlier onboarding choices alongside the current website,
booking, and developer administration features.

## Where it lives

- `apps/web/app/login/`: signup link below either sign-in choice.
- `apps/web/app/signup/`: standard and tailored choices, template and plan forms.
- `apps/web/app/api/auth/signup/`: standard signup request and session handoff.
- `packages/domain/src/owner-signup.ts`: validation and atomic account creation.
- `apps/web/app/request-custom-crm/` and `api/custom-crm-requests/`: existing
  tailored request entry and submission.
- `packages/domain/src/developer-notifications.ts`: existing callback validation
  and transactional notifications.
- `tests/integration/` and existing signup/browser tests: permitted signup,
  disabled modes, transaction boundaries, and onboarding navigation.
- Governing contracts updated with implementation: `../auth.md`,
  `../auth/hosted-classroom-demo.md`, `owner-self-service-signup.md`, and
  `custom-website-signup.md`.

## Behavior

The login page offers a Sign up link for either sign-in selection when the
existing local or active hosted classroom demo policy permits signup. The
signup page offers Standard website and Tailored website & CRM choices.

Standard signup collects the existing owner credentials, business details,
fictional billing address, one of the Bakery, Barbershop, Salon, or Contact
templates, and one of these existing service plans:

| Plan | Displayed price | Existing service |
|---|---|---|
| Standard website | $39/month | Template website, owner editing, hosting and maintenance, business-hours email support |
| Website + standard CRM | $79/month | Standard website plus customers, bookings, calendar, and notes |
| Managed service | $149/month | Website and CRM plus 30 minutes of monthly content changes; additional work quoted separately |

Displayed prices are demo proposals. Checkout and subscription state transitions
remain simulated under `demo-subscriptions.md`; no real payment is collected.

The standard signup API enforces the existing same-origin check, body limit,
strict schema, password policy, normalized email validation, and safe error
envelope. Existing account identities cannot be claimed or reset. The active
classroom policy requires fictional .test account and business email addresses.
Ordinary production and expired classroom policies reject signup with 404 and
no writes. Invalid details return 400 and conflicting identities return 409.

Successful standard signup creates the owner, business, active OWNER membership,
billing address, pending subscription and initial history, existing developer
access grants, and corresponding notifications in one transaction. It issues
the existing owner session and opens subscription checkout. Server code owns
roles and relationships; client-supplied identity or role fields are rejected.

The tailored choice explicitly explains that visitors can request a custom
website and CRM if the four templates do not fit. It presents the existing
contact, requirements, preferred callback date/time, and time zone form. The
callback is requested rather than confirmed. Valid submission stores the
request and developer notifications atomically without creating an account,
business, or subscription. Existing callback validation and abuse controls
remain authoritative. Legacy request links open the tailored signup choice.

Developers entering signup continue to their existing provisioning screen.
Signed-in owners retain the current request-only onboarding behavior and owner
website-creation APIs remain disabled. Existing account activation, ownership
checks, foreign-resource 404 responses, bookings, live websites, editing,
developer administration, and subscription data retain their current behavior.

## Examples

| State / input | Behavior |
|---|---|
| New visitor chooses Salon and Website + standard CRM in an active demo | Account and business commit with a pending CRM subscription; owner enters simulated checkout |
| Visitor needs a website outside the four templates | Tailored choice collects requirements and callback preference; submission creates only a consultation request and notices |
| Signup uses an existing account email | 409; existing credentials and businesses are unchanged |
| Hosted classroom signup uses a non-.test email | 400; no account or business is created |
| Ordinary production or expired classroom signup | 404; no signup writes or session |
| Existing owner calls the retired owner website-creation API | 404; no new website |
| Developer opens signup | Existing client provisioning screen |

## Verify

- Run `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- With a disposable in-memory app on port 3100 and a CDP browser on port 9392,
  run `INQUIRY_TEST_DISPOSABLE=true node tests/browser/signup-options.mjs` to
  exercise keyboard choice selection, all plan/template labels, narrow layout,
  signup, simulated checkout, owner dashboard, and tailored submission.
- Integration checks exercise standard signup's account, membership, selected
  plan and pending history, transaction rollback, duplicate identities,
  disallowed modes, forged fields, and the retained owner creation boundary.
- Exercise both signup choices from login in local development using fictional
  details. Check all four templates and three plan descriptions, complete one
  standard signup and simulated checkout, and confirm its owner dashboard.
- Submit a tailored request with a future callback preference; confirm it in
  the authorized developer inbox and verify it creates no account or website.
- Complete both choices using only the keyboard and inspect a narrow viewport.
- In an isolated classroom test configuration, verify fictional email checks
  and expiry rejection. Confirm ordinary production signup remains unavailable.
- Run the existing signup, developer provisioning, website, and salon/barbershop
  booking regression checks; preserve existing sites and appointments.

## Constraints & decisions

The accepted
[ADR-0026](../../adr/0026-restore-demo-signup-options.md) supersedes the limited
signup restriction in ADR-0025; the accepted ADR is never edited. The
infrastructure authentication contract includes this explicit demo exception.
Signup extends the current release rather than reverting it.
Keep existing prices, entitlements, demo expiry, and identity protections. No
new dependencies or schema migrations are planned.

## Out of scope

Public production self-registration, email delivery/verification, real billing,
automatic tailored-site generation, owner creation of additional websites,
changes to current booking or editor features. Deployment uses the existing
Azure workflow with its original expiry and staged health checks. Existing
subscription lifecycle and developer provisioning specs govern those flows.
