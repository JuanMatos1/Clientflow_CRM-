# ADR-0023: Host the complete classroom CRM demo behind an expiring demo mode

## Status

Accepted

Partially supersedes the development-only test-account and demo-signup limits
in ADR-0015 and ADR-0018 for the explicitly configured, isolated student demo.
Ordinary production deployments retain those limits. It also replaces the
public-site-only student showcase entry in the deploy specification.

## Context

The user expects the Azure project to start at the Clientflow sign-in screen
with Developer and Business owner choices and the documented test accounts.
The delivered link instead opened a fictional business's public preview.
The complete application and `/login` are already deployed, but production
deliberately hides and rejects local test identities and disables demo signup.
The user selected a shared classroom demo, acknowledging that visitors using
the public test credentials share access to those demo records.

The existing Azure resource group and database are dedicated to the temporary
student demonstration. No real customer accounts or CRM records are intended.
The original $25 student-credit budget and expiry remain in force.

## Decision

Introduce explicit server-side `CLIENTFLOW_CLASSROOM_DEMO=1` and
`CLIENTFLOW_DEMO_EXPIRES_AT` configuration for the dedicated student app.
Hosted demo mode requires a valid UTC expiry in the future and no more than
30 days away. Missing, malformed, expired, or excessive lifetime configuration
does not enable test accounts or signup. Local development keeps its current
behavior without these flags. Ordinary production behavior remains unchanged.

Run the optimized production image with `NODE_ENV=production` and `next start`.
Do not switch Azure to a development server. Preserve Secure/HTTP-only cookies,
database-backed sessions, password hashing, role checks, business scoping,
Origin checks, throttling, and error responses.

The Azure app's root is the classroom entry: signed-out visitors reach `/login`,
which renders the existing sign-in design and enables Use test developer and
the owner/template examples. Successful test logins use the existing idempotent
synthetic fixtures and open the actual developer dashboard or owner workspace.
Existing fixtures, passwords, business content, and subscription changes are
not reset on later logins. The public business preview remains a secondary URL.

The hosted demo also offers the existing simulated owner signup/website flow,
including the sign-up link shown in the requested screen. Hosted signup accepts
only fictional `.test` login and business email addresses and explains that
requirement in the form. Local signup retains its existing validation. No email
verification, actual email delivery, real payment, or production account claim
is introduced. Developer/owner CRM, website editing, examples, booking, inquiry,
and simulated subscription features retain their existing authorization rules.

Show a concise shared-classroom notice on the hosted app: visitors must use
fictional information, and public test accounts share demo records. Do not
present these credentials as private accounts or imply production readiness.
Do not copy local data, `.env` files, or private credentials to Azure.

When configured classroom mode expires or becomes invalid, reject login,
session resolution, demo signup, and further private CRM access, including
sessions belonging to signup-created identities. Cap new hosted session expiry
at the classroom expiry. Keep teardown scheduled at the original lifetime.
The login screen explains expiration rather than silently accepting credentials.

Configure the two demo variables only for the dedicated student Container App,
using the existing deployment expiry. Keep all Azure resources, identity scope,
replica limits, database tier, and $25 budget unchanged. No dependency or schema
change is planned. Before activation, verify that the database contains only
the intended fictional demo records and the explicitly provisioned private main
account from ADR-0024, with no unrelated private users or CRM records;
unexpected data stops activation for review.

Update the deploy smoke test to check the CRM login entry and classroom controls
in addition to database health and the secondary public preview. Verify actual
developer and owner authentication, secure sessions, dashboard/CRM access,
and owner example websites on Azure before reporting this deployment corrected.

## Consequences

The hosted experience matches the intended classroom project instead of a
public-site-only preview. Anyone with the displayed test credentials can modify
the shared synthetic demo. This is an explicit temporary demonstration mode,
not a production SaaS launch. Existing scale, photo allowances, throttles, and
expiry remain; the $25 estimate assumes light classroom use and is not a hard
billing cap. Public signup uses fictional addresses and does not send email.

## Alternatives considered

Linking to `/login` alone fixes the entry URL but leaves the requested test
accounts unusable. Private individually provisioned accounts were offered; the
user chose a shared classroom demo. Setting `NODE_ENV=development` in Azure
would change runtime and cookie behavior, so an explicit expiring mode is used.

## Verify

Review `docs/specs/auth/hosted-classroom-demo.md` before implementation. Add
meaningful unit/integration tests for default production rejection, active
classroom fixtures and credential/session acceptance, role/scoping boundaries,
signup `.test` validation, and expired/malformed lifetime rejection for both
fixed and signup-created users. Verify new hosted session expiry and Secure
cookies. Existing local demo tests continue to pass.

Run pnpm test, typecheck, build, provisioning validation, and both Bicep builds.
On Azure, verify the signed-out root opens the requested login, both test roles
work, a synthetic CRM write persists in its authorized workspace, owner template
examples load, and cross-role access stays denied. Confirm the shared notice,
signup behavior, database/storage health, unchanged original expiry, and active
cleanup configuration. Do not enable the hosted flag until this decision and
its feature draft have been approved.
