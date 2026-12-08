---
type: infrastructure
---
# Draft for review: Azure provisioning and bootstrap recovery

## Purpose

The provisioner completes the existing student demo deployment without widening
database or storage firewalls, duplicating resources, or extending its lifetime.
This proposal updates the deploy spec and student demo runbook before the fix lands.

## Proposed contract

- Bootstrap creates the monitoring workspace, Container Apps environment, and
  `clientflow-web` with a Microsoft bootstrap image, ingress disabled, and zero
  minimum replicas. The application deployment updates that same app to the
  private project image and existing public demo configuration.
- Egress discovery reads `properties.outboundIpAddresses` from `clientflow-web`,
  rather than the environment. It waits for a nonempty JSON array of valid IPv4
  addresses and stops before database or storage creation if discovery fails.
- Database and storage ingress retain the existing explicit IP allowlists.
  Missing egress addresses never enable an unrestricted fallback.
- Normal provisioning continues to refuse an existing resource group.
- An explicit bootstrap-resume option accepts only `rg-clientflow-demo` in
  West US 3 with the expected project tag, an unexpired expiry tag, and only the
  expected workspace, environment, and optional bootstrap app. Unexpected
  resources stop recovery before writes. Recovery preserves the original expiry.
- Credentials are requested again, never echoed, and removed from temporary
  files on exit. No failed-run credential is recovered from history or logs.
- Recovery configures the production deployment and expiry variables, runs CI,
  verifies database health and the public demo page, and confirms that the expiry
  workflow is enabled before deployment is reported complete.
- The approved budget remains $25 of student credit for the existing 30-day
  lifetime. No NAT gateway, dedicated plan, or paid networking add-on is added.

## Verify

- Shell syntax validation and both Bicep builds pass.
- Missing, empty, malformed, and non-IP egress responses fail before application
  resource creation; valid app-level addresses become explicit firewall entries.
- Resume refuses expired, foreign, or unexpected existing resources and preserves
  the expiry on the accepted bootstrap state.
- `pnpm test`, `pnpm typecheck`, and `pnpm build` pass in CI.
- The Azure recovery drill completes from a workspace-and-environment bootstrap;
  `/api/health` reports `db: "ok"`, the public demo is visible, and the production
  expiry variables and scheduled teardown are present.
- Actual database and storage connectivity are checked under the IP allowlists;
  a failure stops deployment for review rather than widening access.

## Key ADRs

No accepted ADR is changed. If app-level egress cannot satisfy the existing
network isolation contract, recovery stops and a network architecture ADR is
proposed before implementation continues.
