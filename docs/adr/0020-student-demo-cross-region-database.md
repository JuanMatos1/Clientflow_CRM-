# ADR-0020: Place the student demo database in North Central US

## Status

Accepted

## Context

The Azure PostgreSQL creation request for `Standard_B1ms` in West US 3 returns
`SkuNotAvailable`, although the capabilities endpoint lists that SKU and the
regional quota has capacity. The deployment has a working private bootstrap app,
environment, workspace, storage account, and GitHub identity, but no database
server or migration job. The current deploy spec fixes provisioning to West US 3.

The subscription policy also permits North Central US. Its capabilities list
B1ms with `OfferRestricted` disabled. Current retail rates are $0.017/hour for
B1ms and $0.115/GB-month for its storage: about $15.92 for 720 hours and 32 GB
before student benefits. A SKU listing is not a reservation or guarantee that
an allocation request succeeds.

## Decision

Place only PostgreSQL in North Central US, retaining `Standard_B1ms`, PostgreSQL
16, 32-GB storage, seven-day local backups, and disabled high availability.
Keep the app, migration job, storage, environment, workspace, identity, and
resource group in West US 3. Preserve the existing group expiry and the approved
$25 student-credit budget. No NAT gateway, dedicated compute, new dependency,
or additional role-administration permission is introduced.

Introduce an explicit application-resume mode for this constrained state:

- Read the nonsecret resource names from the failed application deployment.
  Verify the fixed names, matching database/storage suffixes, project tags,
  original expiry, location, and exact existing resource inventory.
- Require the app to remain the private Microsoft bootstrap placeholder and
  the environment to support Standard Consumption. Require the database server
  and migration job to be absent; configured applications or unexpected resources
  stop recovery before writes.
- Reuse the expected storage account and identity without deleting their data,
  resetting storage keys, or changing the existing Contributor scope. Verify
  the existing role assignment and GitHub production federation before reuse.
- Confirm the North Central US B1ms capability, offer restriction, and regional
  Burstable quota before any new allocation. Failures stop for review; there is
  no automatic tier upgrade or additional region fallback.
- Obtain fresh registry input through the hidden prompt. Generate a new random
  database password with Azure-compatible complexity, never print credentials,
  and remove temporary credential files on exit.
- Read valid app-level outbound IPv4 addresses and retain explicit database and
  storage firewall rules. Apply the application template with a separate database
  location parameter, preserving the same resource names and original expiry.
- Complete migrations, public demo seed, health and site checks, restricted
  storage connectivity verification, and expiry configuration before reporting
  deployment complete. A connectivity failure stops for review rather than
  widening ingress.

## Consequences

The existing app environment does not need replacement. Database calls cross
Azure regions, adding latency and potentially billable inter-region transfer.
The budget estimate assumes light demo traffic and retains headroom for this
usage; it is not a hard Azure billing cap. A larger tier or paid networking
change needs a separate cost and architecture review.

The database remains in the same dedicated resource group and under the same
scoped identity. Teardown targets it by name and resource group, so the regional
placement does not require broader permissions or alter ADR-0019's owner
metadata-cleanup step.

## Alternatives considered

Waiting for West US 3 B1ms capacity preserves a single region but blocks the
demo with no promised availability date.

Changing to a larger PostgreSQL tier increases the baseline cost and may not
qualify for the same student free allowance, so it is not selected.

Moving the already working app environment adds replacement work and does not
resolve the database allocation uncertainty, so it is not selected.

## Verify

Tests exercise application-resume rejection paths, original-expiry preservation,
database-location parameter forwarding, and password complexity without real
credentials. Both Bicep templates build, and application CI passes. The live
drill must allocate B1ms in the approved database region and verify migrations,
database and storage access, the public demo, and expiry setup. No trial
allocation is performed before this proposal is approved.
