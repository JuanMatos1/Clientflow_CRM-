---
type: feature
---
# The main developer onboards private developer accounts through the app

## Why

The project owner needs a private main-developer login and a browser workflow
for adding developer teammates without granting account administration to
ordinary developers, owners, or shared classroom test accounts.

## Where it lives

- `packages/db/prisma/`: main capability, account events, append-only migration.
- `packages/domain/src/`: authorization, input validation, directory, writes.
- `packages/auth/src/`: one-time password setup and persisted sessions.
- `apps/web/app/developers/` and private API: account-management UI and operations.
- `apps/web/app/page.tsx`: main-only Developer accounts navigation.
- Setup-password page/API: activation destination from the stored role.
- `apps/migrate/`: explicit private main-account bootstrap.
- `tests/integration/`: database, authorization, activation, and session tests.

## Behavior

At most one user is the main developer, and that user is also a developer.
An explicit maintenance command bootstraps a chosen private email. Public
signup, login, and client flags never assign this capability. Shared test
identities/emails are refused. Bootstrap rejects an existing different main
or a nondeveloper identity; promotion of an existing private developer preserves
its password and revokes sessions. A new main account requires password setup.

Only the activated main sees and uses Developer accounts. The server derives
the actor from the session and rechecks the persisted capability inside writes.
Signed-out APIs return 401; non-main, shared-test, restricted-session, and
unknown-resource access returns 404 without exposing directory contents.

The directory shows private developer names, emails, and pending, expired, or
active state; it excludes shared fixtures and credentials. Creation accepts
only a trimmed 1–100 character name and normalized valid email of at most 254
characters. Existing login, legacy username, or employee identities return a
safe 409. Submitted role, actor, membership, or grant fields are rejected.

One transaction creates a pending developer with no usable password, setup hash,
the main developer's existing explicit business grants, and a creation event.
Failure rolls back all writes. New developers receive neither main authority
nor owner membership. Existing business scoping and future project-developer
provisioning rules remain unchanged.

A success screen shows a setup link once for manual private delivery. Its
32-byte random token is in the URL fragment, only its hash is stored, and it
expires after 24 hours. Directory responses and logs contain no credential
material; no email is sent. Opening setup does not consume the token.

A same-origin setup submission with a confirmed 15–128 character password
atomically claims the token once, stores its salted hash, revokes old sessions,
and creates the normal secure session. The stored developer role leads to `/`;
existing owner activation continues to `/owner`. Existing Origin checks,
throttling, cookie protection, and activation-only access limits apply.

The main can regenerate a pending account's link, revoking previous links and
unfinished sessions and writing an event atomically. Active credentials cannot
be reset through this action. Account events record actor, target, action, and
timestamp for bootstrap, creation, and regeneration, without secrets.

Local and Azure bootstrap are independent. The private main account is separate
from public classroom fixtures; hosted expiry limits its sessions and actions.
No local records or passwords are copied to Azure.

## Examples

| State / input | Behavior |
| --- | --- |
| Activated main opens Developer accounts | Display directory and Create developer |
| Main creates a new fictional teammate | Pending account, scoped grants, event, one-time setup link |
| Recipient claims valid developer link | Activate once and enter developer dashboard |
| Owner claims existing owner link | Preserve activation and `/owner` destination |
| Public test developer requests account administration | 404 and no writes |
| Creation input includes main-role or grant fields | Validation rejection without privilege change |
| Submitted email already belongs to an identity | 409 without changing credentials or ownership |
| Old link is used after regeneration | Reject; only the replacement link works |
| Active account is submitted for regeneration | Reject without a password reset |
| Another main account is bootstrapped | Refuse under singleton and operator checks |

## Verify

Run pnpm prisma:generate after the additive schema change, then pnpm test,
pnpm typecheck, and pnpm build. Tests use real migrated constraints, password
hashes, sessions, and transactions to verify main authorization, non-main/test
rejection, conflicts, scoped grants, events/rollback, one-time activation,
expiry/regeneration, and unchanged owner setup. Removing authorization or
one-time token consumption must make relevant tests fail.

On a disposable local instance, bootstrap a private main, choose its password
through the UI, create/activate a fictional developer, and verify the dashboard
and expected grants. Confirm owners and ordinary developers cannot list or
create developers. Repeat authorized hosted bootstrap/login checks without
placing setup tokens in public logs; confirm hosted expiry and resource cleanup.

## Constraints & decisions

[ADR-0024](../../adr/0024-main-developer-account-management.md) separates account
administration from ordinary developer/business authorization. Bootstrap is an
explicit maintenance operation, not public registration or an email-triggered
grant. Applied migrations, passwords, memberships, and business data remain
intact. Personal emails are operational input rather than source. No dependency
or email service is added.

## Out of scope

Main-role transfer, multiple main accounts, developer deletion/deactivation,
active password recovery, automatic invitation emails, business-grant editing,
and production SaaS readiness are separate features. Shared hosted demo behavior
lives in [hosted classroom demo](hosted-classroom-demo.md).
