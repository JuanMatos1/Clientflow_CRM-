# Test owner inquiries and developer replies

**Use when:** verifying fresh signup, private conversations, notifications, and recovery.
**Last drilled:** local Chromium exercises fresh signup, keyboard inquiry/reply
submission, both notification destinations, saved conversation history, automatic
refresh, failed-refresh recovery with draft preservation, and desktop/390px layouts.
Integration checks cover grants, isolation, throttling, idempotency, and rollback.

## Before you start

Use the local development app and synthetic contact details. Run `pnpm
prisma:generate` after pulling schema changes and restart the local database
process to apply additive migrations; preserve the existing database. Signup
is intentionally unavailable in production until email verification exists.

## Steps

1. Start the local app with `pnpm dev`. Open `http://localhost:3000/login`.
2. Sign in with Use test developer once, then sign out. This ensures the local
   developer account exists before signup assigns explicit business grants.
   Existing developers with grants can also receive the requests.
3. Open Sign up here, choose Standard website, and register a fresh owner with
   synthetic details and a password of at least 15 characters. Choose any plan.
4. From checkout, choose Back to owner dashboard and verify Message developer
   is absent and Support inquiries explains that checkout is required. Open the
   plan-name link and complete successful demo checkout.
   On the owner dashboard, select the speech-bubble Message developer icon in
   the workspace header or Send support inquiry in the Support inquiries section.
   Enter Subject and Message and send the inquiry.
   Confirm the saved thread opens.
5. Sign out and sign in as the developer. Open Notifications, then Open
   conversation & reply on the new change inquiry. Verify the business and
   message and send a reply. The same inquiry is available from business
   details under Owner inquiries & requests.
6. Sign back in as the newly registered owner. Open the notification badge,
   follow the developer-reply alert, and send a follow-up. Verify the developer
   receives the follow-up notification and can read it in the same thread.
7. Refresh and sign back in as both accounts. Confirm the original inquiry,
   replies, sender roles, and times persist. Mark a notification read and
   confirm only that recipient's unread total changes.
8. With separate browser profiles, leave the inbox/thread open and send a
   message from the other account. Verify it appears within 30 seconds in a
   visible tab or on focus. Check keyboard-only submission and a 390px viewport.
9. Temporarily interrupt a refresh request through browser network tools.
   Verify existing messages and unsent drafts remain, with retry feedback.
10. Cancel a previously activated service and verify Support inquiries still
    accepts a new Subject and Message. Confirm the account bar has no subscription
    chip and scrolls out of view with the page, while the business header and
    account card identify the actual plan.

## Automated verification

Run `pnpm exec vitest run tests/integration/change-inquiries.test.ts
tests/integration/owner-self-signup.test.ts
tests/integration/subscription-lifecycle.test.ts`, then `pnpm test`,
`pnpm typecheck`, and `pnpm build`.

Run browser checks against a disposable application, never the ordinary workspace:

1. In a separate terminal under `apps/web`, set `$env:PGLITE_DATA_DIR='memory://'`
   and `$env:CLIENTFLOW_DEV_INSTANCE='inquiry-check'`, then run
   `pnpm exec next dev --port 3100`.
2. With isolated Chromium on port 9391, set
   `$env:INQUIRY_TEST_DISPOSABLE='true'` and run
   `pnpm exec node tests/browser/change-inquiries.mjs` from the repository root.
3. Review screenshots under `artifacts/change-inquiries/`, then stop the
   disposable server. Its synthetic accounts and notifications disappear with
   the temporary database and never enter the ordinary workspace.

To inspect generated alerts left by earlier browser checks, run
`pnpm exec tsx scripts/clean-generated-notifications.ts`. Review its counts, then
use `--apply` to archive and remove only identified fixture/simulated billing
alerts. The command also repairs generic fixture business names. It reports the
temporary backup path and preserves all actual inquiries, replies, and accounts.

## If this did not work

- New inquiry missing from developer view: verify that developer existed before
  signup and has an explicit grant to this business. A developer role alone is
  insufficient; no automatic cross-business access is granted on sign-in.
- An unknown or foreign thread returns 404 by design. Revoked memberships and
  grants also remove related notifications and conversation access.
- A throttled sender waits 15 minutes; messages and inquiries have separate
  limits of 10 new submissions per sender/business/window.
- On a failed send, retry the unchanged draft. The same submission key prevents
  a duplicate inquiry or message if the original response was lost.

## Related

- [Lifecycle and conversations](../specs/businesses/subscription-lifecycle.md)
- [Notifications](../specs/notifications/developer-notifications.md)
- [Local startup](run-local-windows.md)
