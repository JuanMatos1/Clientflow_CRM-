---
type: infrastructure
---
# Email and password establish revocable database sessions

The isolated hosted classroom app explicitly permits development-only test
identities and fictional `.test` signup through the expiring policy in
[hosted classroom demo](auth/hosted-classroom-demo.md). References to local-only
demo flows below include that explicit exception; ordinary production keeps
them disabled. Configured classroom expiry rejects all authentication and
sessions, including nonfixture users, while Secure cookies remain enabled.
Only the private main developer manages developer accounts through
[developer account management](auth/developer-account-management.md), under
ADR-0023 and ADR-0024. Shared test accounts never receive that capability.

The login page offers Developer and Business owner sign-in. The selected option must match the stored account role; it never assigns privileges. Developers log in to the existing Clientflow dashboard. Developers provision accounts with single-use password-setup links; owners set their private password before using the CRM. Previously issued temporary passwords remain supported. Local development also offers the unverified demo signup described by [owner self-service signup](businesses/owner-self-service-signup.md) and [ADR-0018](../adr/0018-local-demo-owner-signup.md). Production self-service signup remains disabled until email verification is implemented.

## Identity and authorization

- currentUserId() resolves an unexpired regular session and returns null for missing, expired, or activation-only sessions. Every private entry calls it before data access. Pages redirect signed-out visitors to /login; APIs return the standard UNAUTHENTICATED 401 error.
- The clientflow_session cookie carries a 32-byte random opaque token. Only its SHA-256 digest is stored in Session. Regular sessions expire after 30 days; activation sessions after 15 minutes. Cookies are HTTP-only, SameSite=Lax, scoped to /, and Secure in production.
- Legacy user-ID cookies, GitHub cookies, headers, and environment identity shortcuts do not authenticate.
- Developers are created by explicit maintenance provisioning or the activated private main developer's account-management flow. Main authority is bootstrapped explicitly and checked from the database. Developer business reads require that user's DeveloperBusinessAccess grant; owner CRM access requires active Employee membership. Foreign and unknown resources return 404.
- The login page redirects existing activation sessions to /change-password, developers to /, and owners to /owner. Password replacement and an existing owner session also return to /owner. The owner entry route redirects to the newest business calendar.
- `/signup` and `POST /api/auth/signup` are available only in `NODE_ENV=development`; other runtimes return 404. On `/login`, a “Don't have an account? Sign up here!” link appears directly below the sign-in button and opens `/signup`. The link is available for either sign-in choice during development and is hidden outside development. Local demo signup collects a website plan, creates one account and business with an active OWNER membership, and stores the selected tier without verifying email. Displayed service prices and benefits are proposals, not activated subscriptions, payment processing, or a live support service. Signup does not claim or reset existing accounts.
- Login, logout, and password replacement require a matching Origin. Server Actions retain Next.js Origin protection.
- Behind Azure HTTPS ingress, Origin must match the request host and exactly the
  app or current revision hostname derived from Azure's runtime metadata. Missing,
  malformed, foreign, insecure, or cross-host origins are rejected; forwarding
  headers alone never establish trust. Outside Azure, the request URL is canonical.

## Public business websites

- /sites/<businessId> and POST /api/sites/<businessId>/contact are explicitly public for businesses with a saved website template. Legacy businesses with no website configuration return 404.
- The website query selects only public business fields. Contact messages are linked to the configured business, not a client-supplied recipient, and private inquiry reads require the current user's active OWNER membership.
- Public contact submissions require same-origin requests, strict validation, an 8 KiB body limit, a honeypot, and an atomic 10-per-15-minute limit per business. No inquiry body is logged.
- All other business, CRM, and inquiry routes retain their existing private session boundary. See [website templates](businesses/website-templates.md) and ADR-0016.

## Credentials and activation

- Developer UI provisioning issues a password-setup link for manual delivery to
  the owner. The link contains a random 32-byte token in its URL fragment;
  only its SHA-256 hash is stored in `User.setupTokenHash`. Pending link accounts
  have no usable password and cannot authorize private CRM access.
- `/setup-password` displays password setup without consuming the token on GET.
  The browser removes the fragment from the visible URL; the page sets a
  no-referrer policy. Same-origin `POST /api/auth/setup-password` validates the
  token, password, and confirmation before activating the owner.
- Setup links expire after 24 hours and can be claimed only once. Activation
  consumes the token, stores the salted password hash, clears pending state,
  revokes previous sessions, and creates a regular session atomically. The owner
  then enters `/owner`. Invalid/expired links direct the owner to the team.
- Link regeneration requires the developer's explicit business grant and a
  pending owner. It revokes previous links, temporary credentials, and sessions;
  it does not reset an active owner's password. Existing temporary-password
  activation remains supported for previously issued credentials and the
  compatibility provisioning API.

- Emails are normalized and validated in packages/domain. Login does not create or claim arbitrary accounts. Passwords are not trimmed or lowercased.
- The local demo signup route validates a new owner and business, stores the selected website plan, creates them with the OWNER membership atomically, and authenticates the new owner. Its signup email is not verified; it is unavailable outside development.
- Salted scrypt hashes use N=32768, r=8, p=3, a random 16-byte salt, and a 64-byte key with timing-safe comparison. Credential format is scrypt$saltHex$keyHex; no plaintext password is stored or logged. Unknown emails perform equivalent hashing work.
- New passwords contain 15-128 characters and match confirmation. Login permits existing passwords up to 128 characters.
- Temporary passwords are generated randomly, expire after 24 hours, and are consumed atomically on first successful login. Their session only authorizes password replacement and logout.
- Password replacement checks the unexpired restricted session again inside the transaction, changes the hash and activation state, revokes prior sessions, and issues a fresh regular ticket. Regeneration revokes pending credentials and sessions and never resets an active owner.
- Login and activation each allow 10 attempts per 15-minute fixed window per normalized email or activation ticket. AuthThrottle stores hashed keys and atomic persisted counters, including attempts against unknown emails. Excess attempts return 429 and Retry-After: 900.
- Logout deletes the persisted session and clears the cookie; replaying the old ticket fails. Auth responses use no-store caching.

## Verify

Run pnpm test, pnpm typecheck, and pnpm build. Run the provisioning feature's manual drill on a disposable app. Integration tests exercise real password hashes, database sessions, activation restrictions on all API exports, developer/owner separation, expiry, regeneration, revocation, same-origin checks, and rate limits.

## Constraints & decisions

Local development displays a Use test account button for each login type. The first login creates fixed synthetic identities and a linked business through an idempotent transaction. The business uses its selected website template's brand name. Legacy generic placeholder names are repaired; custom business names, existing templates, and website content are preserved. A missing template receives one randomly selected standard template.

If the local business has no booking locations, services, hours, or schedulable staff, the fixture adds a sample location, service, team member, and weekday availability so public booking can be tried; existing booking setup is preserved. It starts with an active simulated CRM subscription and transactional history, as described in [demo subscriptions](businesses/demo-subscriptions.md). Fixture setup and later logins create no inbox notifications and do not reset subscription changes.

The synthetic owner's memberships, including websites created while signed in, remain active across sign-ins. The fixture does not reset passwords or claim accounts by email. The public test password is Clientflow-test-2026!; developer emails are developer@clientflow.test and friend@clientflow.test, and the local owner is owner@clientflow.test.

The owner login panel also offers Bakery, Barbershop, Salon, and Contact examples through bakery@clientflow.test, barbershop@clientflow.test, salon@clientflow.test, and contact@clientflow.test, using the same public test password. Each has a separate fixed synthetic owner identity, rejected outside development. Initial login reuses the existing branded synthetic website only when its developer grant, template, and synthetic owner email match; otherwise it creates a dedicated template example. Existing website content, owners, and billing state are preserved. Newly created examples receive active simulated CRM access; subsequent logins do not reactivate or reset plans. Fixture setup emits no inbox alerts.

The Example website selector lists only these four named businesses, with Bakery selected initially. Business dashboard is an owner feature, not an example business or login choice. The original fixed owner account remains usable by entering its credentials manually.

Test-account IDs are fixed in packages/auth/src/test-accounts.ts. Both credential authentication and session resolution reject those identities unless local development or an active explicit classroom policy permits them, including when a development database is reused. The fixture itself is not arbitrary self-registration; simulated signup is described in the owner signup and hosted classroom feature specs.

The optional interactive create-developer command still creates individually chosen developer credentials without exposing passwords as arguments. It is not required for classroom testing.

No production public signup, email delivery, real subscription billing, or active-account password recovery is included. Keep applied migrations and legacy records intact. ADR-0003 and ADR-0013 describe retired identity mechanisms.
