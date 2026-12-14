# ADR-0026: Restore standard signup alongside tailored website requests

## Status

Accepted

Supersedes only ADR-0025's prohibition on anonymous standard signup in local
development and the active hosted classroom demo. ADR-0025 remains immutable.
Developer provisioning and existing owner website-creation restrictions remain
in force outside this explicit signup exception.

## Context

The existing release includes branded websites, live owner editing, and salon
and barbershop booking. Its developer-only creation decision also removed the
earlier signup flow with subscription choices and tailored website consultation.
The project owner wants those signup options restored while preserving the
current release's completed work.

## Decision

Restore the anonymous standard signup flow only where the existing demo policy
permits it. Offer four existing templates and the existing Standard website,
Website + standard CRM, and Managed service plans. Preserve their current prices,
entitlements, and simulated checkout. Create the account, business, OWNER
membership, pending subscription, access grants, notifications, and associated
history transactionally, then authenticate the new owner and open checkout.

Alongside standard signup, offer a tailored website and CRM consultation when
the templates do not meet the visitor's needs. This uses the existing callback
request workflow and never creates an account or website automatically.

Keep ordinary production signup disabled. Active hosted classroom signup uses
fictional .test email addresses and the existing expiry and isolation policy.
Existing accounts cannot be claimed or reset through signup. Developers continue
to use authenticated provisioning. Existing owners keep their current dashboard
and creation permissions; adding another website through owner APIs is outside
this restoration.

## Consequences

Preserve current booking, website rendering/editing, tenant authorization,
developer administration, Azure deployment, and existing subscription behavior.
No dependency, schema migration, account reset, or billing reset is required.
Restore only the signup code paths and update their governing specs and tests.
No live payment processing or email verification is introduced.

## Verification

Follow docs/specs/businesses/signup-options-restoration.md. Verify signup succeeds
in permitted modes, disabled/expired modes reject without writes, duplicate
accounts cannot be claimed, tailored requests remain request-only, and the
existing developer-only owner creation boundary still holds. Run pnpm test,
pnpm typecheck, and pnpm build before implementation is declared complete.
