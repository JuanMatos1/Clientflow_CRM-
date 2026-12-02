---
type: feature
---
# Subscription history and support conversations reflect persisted account activity

## Why

Owners need a credible billing experience: clear plan benefits, payment history,
predictable cancellation, recovery from failed payments, and timely alerts.
An owner can create an account, send a change inquiry from their dashboard,
and have that exact inquiry appear in the developer workspace.
Developers can reply to the owner, and both sides can continue the conversation
without losing its history when they leave the app.
Developers receive notifications from committed signups and messages, with no
test-generated alerts or simulated billing notifications. They need notifications that remain accurate while their workspace is
open. The experience runs locally without collecting money or payment details.

## Where it lives

- `apps/web/app/signup/` and owner dashboard: account creation and a discoverable
  Message developer icon with submitted inquiry history.
- Developer business request pages and owner inquiry details: private change
  inquiries, saved conversation threads, and reply forms.
- `apps/web/app/subscription/`: account summary, plan comparison, confirmation,
  billing history, and clearly separated demo tools.
- `apps/web/app/notifications/` and workspace headers: recipient-scoped inbox,
  filters, pagination, unread badge, and automatic refresh.
- `apps/web/app/api/subscription/` and `apps/web/app/api/notifications/`:
  authenticated same-origin mutations and private reads.
- `packages/domain/`: validation, authorization, transactional billing changes,
  entitlement checks, notification delivery, and recipient-scoped queries.
- `packages/db/prisma/`: additive lifecycle, billing-record, and notification
  migrations; existing migrations remain unchanged.
- `tests/integration/`, domain tests, and existing subscription/notification
  runbooks: lifecycle, isolation, rollback, and user-flow verification.

## Behavior

### Account creation and change inquiries

- The primary flow is Create account, activate a service through checkout,
  enter the owner dashboard, open the Message developer icon, and send an
  inquiry using Subject and Message. Developers see the saved inquiry and reply.
- The existing local signup creates a real persisted owner account, business,
  active OWNER membership, and explicit grants to existing developer accounts
  atomically. Signing out and signing back in preserves the account and requests.
  Duplicate email addresses do not claim or reset an existing account.
- Owners can send support inquiries after their first completed checkout,
  regardless of the plan's current billing status or website publication.
  A persisted paid-period start identifies prior activation; currently active
  services and legacy service access also remain eligible. Pending first checkout
  cannot create inquiries through the UI or API. Sending an inquiry does not
  grant paid support or consume Managed developer minutes. Existing paid
  feature-request allowances and Managed fulfillment remain separate.
- A small speech-bubble icon labeled Message developer appears in the selected
  owner's workspace header after service activation, alongside a visible Support
  inquiries section with a labeled send button. Both open a keyboard-accessible
  dialog with exactly two fields: Subject (1-100 trimmed characters) and Message
  (1-2000 trimmed characters). Escape or Close dismisses it and restores focus;
  reopening retains an unsent draft. Existing threads remain readable and
  replyable after service expiry; the gate applies to new inquiries.
  It shows pending, validation, success, and retryable error states. A success
  message appears only after the transaction commits. Submission is an inquiry,
  with no promise that work has been accepted or paid for.
- The server derives the sender and business authorization from the verified
  session and active membership. The saved inquiry records the business,
  submitting owner, title, description, and creation time. Owners can review
  their business's submitted inquiries after refresh and subsequent login.
- Saving an inquiry and notifying explicitly granted, active developers is one
  transaction. Developers see an unread alert and the full inquiry in that
  business's Owner inquiries and requests page, including sender, business,
  submitted time, and message. The alert links directly to that business's
  request page. Ungranted developers cannot see private inquiry details.
- A per-user/business limit of 10 inquiries per 15 minutes is enforced
  transactionally. Excess submissions return 429 without saving an inquiry or
  notification. The UI prevents repeated clicks while submission is pending.
- Foreign or unknown business/inquiry IDs return 404. Owners cannot impersonate
  another sender or submit into another business. Inquiry contents stay out of
  public website projections and application logs.
- Signup remains available only in development under the current auth contract.
  Hosted self-registration requires verified email and a separately reviewed
  auth decision; hiding or bypassing the environment restriction is not a fix.

### Developer replies and owner conversations

- Each general change inquiry has a private conversation thread. A granted
  developer opens the inquiry from their notification and replies in that
  thread. The submitting owner can read the reply and send a follow-up from
  their inquiry history or the reply notification.
- The original inquiry appears first, followed by persisted replies ordered
  by creation time and a stable ID tie-breaker. Each entry shows the sender's
  display name, role at sending, readable timestamp, and message. Refreshing,
  signing out, or signing in from another session preserves the conversation.
- Only the submitting owner with an active OWNER membership and active
  developers with an explicit grant to the inquiry's business can read or
  reply. Other business owners, staff, unrelated users, and developers without
  grants receive 404. Authorization is checked again inside every reply
  transaction; an open browser tab cannot reuse a revoked membership or grant.
- Replies require a trimmed plain-text body of 1-2000 characters. The server
  derives the sender, role, business, thread, and recipients from the verified
  session and authorized inquiry. Submitted sender or recipient IDs cannot
  redirect delivery. Message text is rendered as text and is never exposed on
  public websites or in application logs.
- A developer reply creates an unread owner notification linking directly to
  the conversation. An owner follow-up notifies active, explicitly granted
  developers. The sender never receives an alert for their own message.
  Revoked or inactive recipients receive no new messages or notifications.
- Saving the reply, recording its history event, and creating recipient
  notifications is one transaction. Failure rolls everything back. Each
  submission has a client-generated idempotency key scoped to its sender and
  thread; retrying that key with the same message returns the existing result
  without another reply or alert, while changed content returns 409.
- A per-user/business limit of 10 new replies per 15 minutes is enforced
  transactionally; idempotent retries do not consume another slot. Excess
  submissions return 429 without creating messages or notifications.
- The reply form disables repeat submission while pending, retains the draft
  on error, and clears it only after confirmed success. Accessible success and
  error feedback explain whether the reply was saved. The visible conversation
  refreshes every 30 seconds while the tab is visible and immediately on focus,
  retaining existing messages and unsent draft text if refresh fails.
- Notification read state is independent per recipient. Viewing the thread
  does not claim that the other participant has read a message. Replying or
  marking an alert read does not mark the inquiry accepted, implemented, or paid.

### Subscriptions

- The summary shows the business, current plan, monthly USD price, effective
  status, billing period, renewal timing, and any scheduled cancellation.
  Plan cards compare existing benefits and identify the current selection.
  Dates have readable formatting and an explicit time zone.
- Checkout and plan changes show the server-owned price, effective date, and
  access consequences before confirmation. Pending submissions disable repeat
  clicks; success and actionable errors are accessible to assistive technology.
- Billing remains explicitly simulated. No card or bank details are requested.
  Failure and manual-renewal controls appear in a separate Demo tools section.
  Renewal timing explains that a manual demo action is required; no automatic
  charging is implied.
- Cancellation disables renewal at the end of the existing paid period and
  preserves paid access until that exact instant. Without a future paid period,
  cancellation takes effect immediately. Repeating a scheduled cancellation
  produces no duplicate event. Resuming before period end clears the schedule
  without charging or extending the period. After expiry, recovery requires a
  successful simulated payment.
- Successful same-plan payment extends a future paid-through date by one
  calendar month; otherwise it starts a month from server time. Month-end dates
  clamp to the last valid day. A successful plan change starts a new month
  immediately with no proration. A payment clears scheduled cancellation.
- Failed payment marks the subscription past due and blocks paid features,
  with a visible retry action. Website editing and stored business data remain
  available under the existing image and authorization rules.
- Each payment attempt creates a durable demo billing record containing a
  unique reference, business, plan, server-owned amount/currency, timestamp,
  outcome, and covered period on success. Failed attempts never appear paid.
  The UI labels these simulated records rather than real invoices or receipts.
- Subscription, billing record, and audit event commit
  atomically. Expected-version checks reject stale or replayed payment requests
  with 409 and no duplicate records. Repeated cancellation/resumption does not
  create duplicate history. Billing simulations create no inbox notifications.
- Active owners and explicitly granted developers can manage the subscription.
  Foreign and unknown business references return 404. Identity comes from the
  verified session; submitted user IDs never establish permission. Invalid
  input returns 400; errors use `{ error: { code, message } }`.

### Notifications

- Successful account registration creates one new-account notification for
  each active developer granted access to that business. Signup, grants,
  subscription enrollment, and notifications commit atomically; failed or
  duplicate registrations produce no new notification.
- Billing simulations and test-account initialization create no notifications.
  Payment attempts and subscription changes retain their billing/audit history.
  Browser verification uses a separate temporary database so synthetic signups
  and messages do not appear in the ordinary workspace.
- Owners use `/notifications` to see their own authorized
  developer-reply alerts. Their dashboard header includes the unread badge.
  Developers retain their existing business, prospect, and monitoring alerts
  alongside authorized new-account and inquiry-follow-up alerts. Each recipient has independent read
  state. Staff cannot access private support alerts. Signed-out page requests
  redirect to login; signed-out APIs return 401.
- Business notification visibility, unread counts, and read mutations recheck
  active membership or developer grants. Revoked access hides the related
  alerts immediately; foreign notification IDs return 404.
- New-account actions open the authorized business details. Reply and follow-up
  actions open the exact authorized inquiry conversation.
  Notifications describe actual committed activity; sample events are never
  inserted just to populate the interface.
- Header badges and the open inbox refresh every 30 seconds while the tab is
  visible and immediately on focus. Requests do not overlap; polling stops
  when the component unmounts or the session expires. A refresh failure retains
  the last successful state and exposes retry instead of displaying a false
  zero count or empty inbox.
- The inbox supports All and Unread filters and pages of 25 using a stable
  created-time/ID cursor. The unread count covers every authorized record,
  including records outside the loaded page. Marking one or all read refreshes
  the inbox and badge after server confirmation. Mark all read covers records
  present when the action starts; subsequent arrivals remain unread.
- Rows expose type, read state, readable time, exact timestamp/time zone, and
  a specific action label. Navigation does not implicitly mark an alert read.
  Loading, empty, error, and pending states are distinct. All controls work
  with a keyboard and fit narrow screens.

## Examples

| State / input | Observable behavior |
|---|---|
| New owner registers before checkout | Message developer icon is absent; direct new-inquiry requests are rejected without writes |
| Owner activates a service and sends Subject and Message from the icon | Inquiry persists; explicitly granted developers receive an alert and can reply |
| Owner signs out and back in | The same business and submitted inquiry history are available |
| Standard owner with active service asks about a change | General inquiry is accepted without granting paid fulfillment |
| Developer follows an inquiry alert | The correct business request page shows sender, timestamp, title, and description |
| Granted developer replies to an inquiry | Reply and history persist atomically; the submitting owner receives one unread alert linking to the conversation |
| Owner follows the reply alert and sends a follow-up | Both sides see the saved thread; granted developers receive a follow-up notification |
| A reply request is retried with the same key and content | The existing result is returned without another message or notification |
| A developer's grant is revoked before replying | 404; no message, history, or notification is created |
| Notification creation fails during a reply | The reply and history roll back; the form retains the unsent draft |
| Owner submits an eleventh inquiry within 15 minutes | 429; no extra inquiry or notification is created |
| Owner completes CRM checkout | CRM access activates and one successful demo billing record persists; no simulated billing notification is created |
| Owner schedules cancellation with two weeks remaining | Renewal is disabled; access continues until the displayed period end |
| Owner resumes before that date | Schedule clears; paid-through date stays unchanged and no payment record is created |
| Scheduled cancellation reaches the exact period end | Paid access stops; website editing and stored records remain |
| Payment fails and a later retry succeeds | Separate failed and successful billing records appear; access returns after success |
| Two payments submit the same expected version | One succeeds; the other returns 409 without duplicate billing or alerts |
| Owner submits another business's ID | 404; no state, billing record, history, or notification changes |
| More than 25 unread alerts exist | Badge shows the full total; inbox offers subsequent pages |
| Grant is revoked after a signup or inquiry alert was delivered | Alert disappears from lists/counts and direct read mutation returns 404 |
| Notification refresh fails | Existing data remains visible with retry feedback |

## Verify

- Run `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- Register a fresh local owner through the UI, verify the icon is absent before
  checkout, activate a service, and send Subject and Message through the icon.
  Sign out and sign in as an explicitly granted developer.
  Verify the unread alert and full saved inquiry, then sign back in as the
  owner and verify persisted history. Verify inactive plans cannot create new
  inquiries before their first activation; established customers retain support
  inquiries and existing conversations even after cancellation or expiry.
- Integration tests cover inquiry validation, rate limits, unauthorized
  businesses, sender derivation, revoked grants, and rollback if notification
  creation fails. Verify new signup grants make the inquiry reachable from
  the developer dashboard without manual database edits.
- Continue the fresh-account drill: reply as the developer, sign in as the
  submitting owner, verify the unread reply alert, open its exact conversation,
  send a follow-up, and verify the developer receives it. Refresh and sign in
  again as both roles to confirm message order and persistent history.
- Reply integration tests cover owner/developer isolation, revoked access,
  sender impersonation, validation, plain-text rendering, rate limits,
  concurrent idempotent retries, changed-content conflicts, notification
  recipients, independent read state, and transactional rollback. Verify
  polling preserves unsent drafts and visible messages during refresh errors.
- Integration tests cover transactional rollback when billing/history/alert
  creation fails, stale and concurrent payments, recipient isolation, grant
  revocation, pagination, global unread counts, and read-action arrival races.
- Controlled-clock tests cover month ends, cancellation/resumption, exact
  expiry, and successful recovery without losing a future paid-through date.
- Verify migration compatibility: legacy businesses retain access; previous
  immediate cancellations stay canceled; historical payments are not invented.
- On disposable data, complete checkout, reload billing history, schedule and
  resume cancellation, fail payment, and recover. Confirm displayed state,
  direct CRM access, history, and owner/developer alerts agree at every step.
- With two authorized sessions, trigger an event and verify badge/inbox refresh
  within 30 seconds, independent read state, correct action destinations,
  focus refresh, and recovery after a failed refresh.
- Complete subscription and inbox controls using only the keyboard, then
  repeat at a narrow viewport and inspect loading and error states.
- `INQUIRY_TEST_DISPOSABLE=true pnpm exec node tests/browser/change-inquiries.mjs`
  runs only against a temporary PGlite app on port 3100 and isolated Chromium
  on port 9391; it rejects the ordinary workspace on port 3000. It registers a synthetic
  owner, submits and replies from both roles, verifies polling/draft recovery,
  exercises billing transitions, and records desktop/mobile screenshots.
- Support conversations use a request summary, business identity, response
  status derived from the latest message, chronological message cards, and a
  reply composer. They do not expose polling intervals or implementation notes.

## Constraints & decisions

- No dependencies, paid services, or payment-provider accounts are added.
  Real charges, taxes, refunds, proration, grace periods, and automatic renewal
  jobs require separate scope. Notifications remain in-app; email, SMS, and
  browser push delivery are not represented as active services.
- Expiry and scheduled cancellation are evaluated during reads and access
  checks; no background scheduler is required and no expiry alert is promised.
- Existing prices, plan benefits, legacy access, website publication, role
  boundaries, and retained customer data keep their existing contracts.
- General change inquiries are a contact channel for established service customers, separate from
  paid feature requests and Managed work. The owner-signup, owner-dashboard,
  and notification specs are reconciled with this distinction in implementation.
- Conversations belong to general change inquiries. Replies are immutable;
  message editing, deletion, attachments, typing indicators, read receipts,
  email delivery, and changes to legacy feature-request or Managed threads are
  outside this increment. Existing inquiries and notifications remain intact.
- Production signup is constrained by [auth](../auth.md); enabling it requires
  email verification and an ADR rather than bypassing the infrastructure contract.
- This lifecycle replaces immediate cancellation in
  [demo subscriptions](demo-subscriptions.md) and extends the developer-only
  inbox in [notifications](../notifications/developer-notifications.md).
  Implementation reconciles those specs and their runbooks in the same diff.
- Applied migrations, accepted ADRs, environment files, and local database or
  storage directories are not edited.
- Placeholder fixture names are replaced by the selected website's established
  brand name, preserving custom business names and existing conversation text.
- Generated-notification cleanup is local-only and restricted to explicitly
  granted businesses, recognized browser-fixture identities, and simulated
  billing types. It archives the selected records before removing alerts and
  never removes inquiries, replies, accounts, or billing history.

## Out of scope

- Real payment-provider checkout, webhooks, and collection of payment methods.
- External message delivery and owner alerts for unrelated CRM activity.
- Managed-service fulfillment changes; see [managed service](managed-service.md).
- Hosting deployment, uptime-provider setup, and automatic billing workers.
