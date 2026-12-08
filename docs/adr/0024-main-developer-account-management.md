# ADR-0024: One private main developer manages developer accounts

## Status

Accepted

Extends ADR-0014's explicit provisioning with a main-only browser workflow;
ordinary developer permissions and business grants remain in force.

## Context

The project owner requests a private main-developer account and the ability to
create developers through the app. Existing developers have only `isDeveloper`
and are created through a maintenance command. Shared classroom test developers
must not receive private account-administration authority.

## Decision

Add persisted `isMainDeveloper` capability. An append-only migration enforces
at most one main account and requires it to be a developer. Bootstrap the
operator-selected private email explicitly through maintenance, never login,
public signup, a client role flag, or hardcoded email. Personal account email
is operational input, not public source or a fixture.

Bootstrap rejects shared test identities/emails, an existing different main,
and existing owner/nondeveloper identities. An existing private developer can
be explicitly promoted without replacing its password; revoke its sessions.
A new main identity is pending until its holder chooses a password through a
one-time setup link. No existing account is claimed or reset by email alone.

Only an activated main developer sees Developer accounts and can list private
developers or create a developer with a name/email. Server operations resolve
the actor from the session and recheck the main capability transactionally.
Owners, ordinary developers, public test identities, and restricted sessions
cannot administer accounts. Existing 401/404 and safe error contracts apply.

Creation atomically rejects existing identities, creates a pending developer
without a usable password, copies only the main developer's existing explicit
business grants, and writes an account event. A new developer receives no main
capability or owner membership. Future business provisioning retains its
existing project-developer grant behavior.

Reuse setup-link activation: random 32-byte fragment token, hash only in the
database, 24-hour validity, 15–128 character confirmed password, and one-time
transactional claim. Opening the link does not consume it. Developers finish
at `/`; owners retain `/owner`. Pending link regeneration revokes the earlier
link and unfinished sessions; it cannot reset an active account. Display a new
link once for manual private delivery. No email is sent and no password/token
is included in directory results or logs.

Record bootstrap, creation, and regeneration in a transactional account-event
table with actor, target, action, and timestamp, without credential material.
Public test identities remain explicitly ineligible even if misconfigured.
There is no browser main-role assignment or transfer endpoint.

Bootstrap each requested environment independently; do not copy local records
or credentials to Azure. Hosted classroom expiry applies to the private main
account as well. Main account metadata stays private while classroom CRM data
remains fictional. No new dependency is planned. Existing Azure resources,
student-credit budget, replica limits, and expiry remain unchanged.

## Consequences

The owner can onboard teammates without sharing administrative credentials.
Shared test developers retain classroom tools but cannot create privileged
accounts or see the private developer directory. Each recipient sets their own
password, and business authorization remains separate from account management.

## Alternatives considered

Giving all developers account administration would grant that power to public
test credentials. Hardcoded privileged emails or promotion on login would turn
identity input into authority. Terminal-only creation does not meet the browser
workflow requested by the user.

## Verify

Review `docs/specs/auth/developer-account-management.md` before implementation.
Test singleton/role constraints, main-only authorization, test-account exclusion,
identity conflicts, grant scoping, rollback and account events, activation
replay/expiry/regeneration, Secure cookies, and developer/owner setup routing.
Run pnpm prisma:generate, test, typecheck, and build, plus affected deployment
checks. Drill bootstrap, activation, creation, and denied non-main access locally
and on Azure. Bootstrap the chosen private account only after approval; its
holder chooses the password in the setup UI, never in chat.
