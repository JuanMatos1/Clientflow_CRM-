# Bootstrap the private main developer and onboard teammates

Use a private interactive terminal with access to the intended application
database. Never run account bootstrap in public CI or paste setup tokens into
issues, source files, screenshots, or logs. Local and Azure accounts are separate.

1. Apply migrations and generate the client through the normal deployment or
   local startup. The additive main-role migration must be present.
2. Locally, from the repository, run `pnpm --dir apps/migrate bootstrap-main`.
   Enter the chosen private email and display name at the prompts. Do not use a
   public test email. On Azure, open a private Container App console on the
   current web revision and run the same command from `/workspace`.
3. Open the returned setup path on that environment's origin. Its fragment is
   a one-time credential; the account holder chooses and confirms their password
   in the setup UI. No password is supplied to the operator or chat.
4. An existing active private main keeps its password on a repeated bootstrap.
   An existing pending main can receive a replacement setup link; the old link
   becomes invalid. Another main or a nondeveloper identity stops bootstrap.
5. After activation, choose **Developer accounts** on the dashboard. Enter a
   teammate's name and private email, then share the newly displayed setup link
   directly with that recipient. No email is sent automatically.
6. The recipient activates within 24 hours and enters the developer dashboard.
   Pending/expired invitations can be regenerated from the account directory;
   active passwords cannot be reset there.

## Verify

The main sees Developer accounts; an ordinary developer and shared test account
cannot open the page or use its API. A new developer has only the main's copied
existing business grants, no owner membership, and no main capability. Creation
and regeneration each record an account event. Test expired and reused setup
links on disposable accounts. Confirm normal owner activation still opens the
owner workspace. Hosted access and sessions remain bounded by the original
classroom expiry, and automatic cleanup stays active.

## Recovery

Do not overwrite an existing password, convert an owner by matching email, or
change role flags through public requests. A different existing main requires
review; main-role transfer and active password recovery are outside this runbook.
