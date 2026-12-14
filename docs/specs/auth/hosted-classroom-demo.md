---
type: feature
---
# The hosted classroom project starts with usable CRM sign-in

## Why

Classroom visitors need to demonstrate the complete Clientflow workflow from
sign-in through developer and owner dashboards, CRM records, and business
websites. A fictional business's public preview does not expose that project.

## Where it lives

- `packages/auth/src/`: shared runtime demo policy, authentication and sessions.
- `packages/domain/src/local-test-accounts.ts`: existing synthetic fixtures.
- `packages/domain/src/owner-signup.ts`: anonymous demo signup and retired owner creation guards.
- `apps/web/app/login/`, `apps/web/app/signup/`, and the app layout: entry UI.
- `infra/application.bicep`: dedicated student app configuration.
- `.github/workflows/ci.yml`: classroom entry smoke verification.
- `docs/specs/auth.md`, `docs/specs/deploy.md`, and the Azure runbook: contracts.

## Behavior

The signed-out application root redirects to `/login`. The login retains the
existing design, Developer/Business owner choices, Use test developer control,
and owner example selector. Test credentials are offered in local development
and in explicitly enabled, unexpired hosted classroom mode. They are rejected
in ordinary production even if fixture records exist in the database.

Hosted mode requires `CLIENTFLOW_CLASSROOM_DEMO=1` and a valid future UTC
`CLIENTFLOW_DEMO_EXPIRES_AT` no more than 30 days away. Local development is
unchanged. Production uses the optimized build and HTTPS-secure cookies.

Test login initializes only the known synthetic fixtures idempotently and uses
normal password authentication and role checks. Developers enter the developer
dashboard; owners enter their authorized business workspace. Current fixture
data and simulated subscription changes are not reset. Foreign resources
continue to return 404, and signed-out private APIs return 401.

The hosted app displays a shared classroom notice instructing visitors to use
fictional data and explaining shared test-account access. The existing public
business preview remains a secondary page, not the classroom entry URL.

The signup link opens standard subscription/template signup and tailored
consultation under [signup restoration](../businesses/signup-options-restoration.md)
and ADR-0026. Standard signup requires fictional .test account and business
emails and creates a pending simulated subscription. Consultation creates no
account or business. Existing owners continue to request additional websites
from developers; owner self-creation APIs remain closed.

Invalid or expired configured hosted mode rejects authentication, sessions,
signup, and private CRM access for fixed and existing owner users. New hosted
sessions end no later than the demo expiry. The login explains that the demo
is unavailable or expired. Resource teardown retains the original expiry.

Activation requires verifying the dedicated database contains only intended
fictional demo records and the explicit private main account from
[developer account management](developer-account-management.md), without
unrelated private users or CRM data. Unexpected data stops
activation for review. Existing local data and credentials are never copied.

## Examples

| State / input | Behavior |
| --- | --- |
| Signed out, active hosted demo, `/` | Redirect to the Clientflow login with test controls and shared notice |
| Correct test developer credentials | Create/reuse synthetic fixtures and open the developer dashboard |
| Correct test owner credentials | Open the authorized owner workspace and examples |
| Production without the explicit flag | Hide test controls and reject fixed test identities |
| Valid fictional anonymous signup in active classroom mode | Create owner and business atomically, then open simulated checkout |
| Website consultation request | Request-only workflow; developers create websites |
| Wrong account type or foreign business ID | Reject login or return 404 without granting a role |
| Classroom expiry reached, existing regular session | Reject private access and require sign-in; no further demo login |
| Local development without hosted flags | Preserve current local demo behavior |

## Verify

Run pnpm test, pnpm typecheck, pnpm build, provisioning validation, and both
Bicep builds. Tests exercise actual password/session behavior, fixture gating,
role and business boundaries, fictional signup, owner creation rejection, and the invalid/expired time
boundaries. Ordinary production rejection remains covered.

On Azure, follow the signed-out root to `/login`, compare it with the requested
layout, sign in as both roles using displayed test controls, and verify the
developer dashboard, owner workspace, example websites, and one synthetic CRM
write/read. Check the shared notice and demo signup exception. Confirm database/blob/
queue health, unchanged original expiry, and active scheduled cleanup.

## Constraints & decisions

[ADR-0023](../../adr/0023-hosted-classroom-crm-demo.md) permits this exception
only for the isolated, expiring student demo. Public test accounts share their
records; no privacy or production-readiness claim is made. Existing session,
password, Origin, throttle, business-scoping, and transaction contracts apply.
The production runtime, Azure resources, replica limits, tier, and approved
student-credit budget stay unchanged. No dependency or schema change is needed.

## Out of scope

Production SaaS authentication, verified email signup, real billing, private
customer data hosting, automatic email delivery, and migration of local records
are outside this classroom deployment; see the authentication and owner-signup
specifications for their existing limits.
