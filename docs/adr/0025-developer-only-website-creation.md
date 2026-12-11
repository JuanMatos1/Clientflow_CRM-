# ADR-0025: Developers exclusively create client websites

## Status

Accepted

Supersedes the owner and anonymous website-creation permissions in ADR-0017,
ADR-0018, and ADR-0023. Their unrelated editing, classroom isolation, expiry,
and simulated billing decisions remain in force. Accepted ADRs stay immutable.

## Context

The project owner requires website creation to be exclusively a developer
capability. The existing local/classroom signup flow allows anonymous visitors
to create an owner and business, and existing owners to add another website.
Removing only dashboard buttons would leave those permissions available through
direct routes and domain calls.

## Decision

Use the existing authenticated developer provisioning workflow to create all
client businesses/websites and deliver owner activation links. Server-side role
and explicit business-grant checks remain authoritative. Ordinary developers
retain provisioning capability; only the private main manages developer accounts.

Remove owner website-creation actions, including the empty-dashboard variant.
Disable standard self-service creation through signup and owner-websites APIs
and through their domain functions. Nondeveloper callers cannot create a business
by forging role fields or choosing another route. Signed-out private creation
requests receive 401; signed-in unauthorized or retired creation routes return
404. Rejected calls write no accounts, businesses, memberships, subscriptions,
notifications, grants, or history.

Signup entry points offer the existing consultation/request workflow instead
of creating websites. Such requests do not create an owner account or website.
Developers reaching signup continue to their provisioning screen. Owners retain
editing and scheduling access to every already-authorized existing business.

Implement and verify locally before a separately requested Azure rollout.

## Consequences

Existing credentials, memberships, websites, appointments, subscriptions, and
billing history remain intact. No data migration, dependency, or new auth role
is needed. Specs and tests that previously asserted owner self-creation must
describe and enforce the new developer-only boundary.

## Verification

Exercise developer provisioning and owner activation, owner dashboard variants,
direct signup URLs, anonymous/owner/developer API attempts, forged role fields,
and direct domain calls. Rejected attempts leave database counts unchanged.
Run pnpm test, pnpm typecheck, and pnpm build.
