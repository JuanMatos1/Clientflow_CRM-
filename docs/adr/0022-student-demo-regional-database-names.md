# ADR-0022: Use distinct database names for the approved regional attempts

## Status

Accepted

Partially supersedes ADR-0021's requirement to preserve the PostgreSQL server
name. Its two-region limit, service tier, cost budget, expiry, and recovery
checks remain in force. Existing resource names remain unchanged.

## Context

The Central US request using `clientflow-pg-d4f671d6` stopped during validation
with `InvalidResourceLocation`: Azure says the name already belongs to North
Central US. A direct PostgreSQL resource GET returns `ResourceNotFound`, both
server and resource lists show no database, and the application deployment
record remains the failed North Central US request. Thus Central US has not
yet reached database allocation, and the Canada capacity-fallback requirement
has not been met.

This is consistent with a stranded name/location association after failed
provisioning. Changing a resource's location through the same identity is not
supported. Repeatedly submitting the same name cannot resolve this validation
error. See [Azure deployment modes](https://learn.microsoft.com/en-us/azure/azure-resource-manager/templates/deployment-modes)
and [the matching PostgreSQL failure report](https://learn.microsoft.com/en-us/answers/questions/5745887/postgresql-not-showing-in-azure-resource-group-but).

The verified group still contains the expected workspace, Standard Consumption
environment, private placeholder app, storage account, and GitHub identity.
There is no database or migration job and no customer database data to migrate.
ADR-0021's fixed-name contract prevents proceeding with a fresh database name
without this amendment.

## Decision

Use a deterministic distinct PostgreSQL name for each already approved region:

| Target | Database name for this recovery |
| --- | --- |
| Central US | `clientflow-pg-d4f671d6-cus` |
| Canada Central, only after an eligible Central US allocation failure | `clientflow-pg-d4f671d6-cac` |

Derive the shared eight-hex project suffix from the validated existing storage
name. Validate legacy failed names and the new region-specific database names
against that suffix and their recorded region; arbitrary names are refused.
Central US may resume the failed North Central US record because its previous
request was rejected before an allocation began. A failed Central US allocation
still cannot be repeated, and Canada still requires a verified Central US
capacity/SKU provider failure and every existing constrained recovery check.

Before creating the selected name, check that name's availability and require
the resource inventory and PostgreSQL list to contain no database. Retain the
exact expected existing five resources and all private-app, storage firewall,
identity, federation, quota, and original-expiry checks. Do not delete existing
resources or attempt to clear the stranded name association. Stop for review
if an actual server, job, or unexpected resource appears.

Use only the approved Central US then conditional Canada Central sequence,
B1ms PostgreSQL 16, and 32 GB storage. The $25 student-credit budget and
`2027-01-07T17:59:41Z` expiry remain unchanged. Names add no service or recurring
charge. Update the GitHub production `AZURE_POSTGRES_SERVER` variable to the
selected new name before allocation so scheduled cleanup targets any server
created by that attempt. On fallback, confirm the first server is absent before
changing this variable to the Canada name. Other production variables remain
unchanged.

No allocation with the new names is authorized before approval. Once approved,
implement the provisioner/name validation and tests, update the deploy spec and
runbook, and continue the existing live verification sequence. Accepted ADRs
and landed postmortems remain unchanged.

## Consequences

Fresh database identities avoid the observed location conflict without deleting
the existing app environment or storage. Azure may still reject allocation for
capacity. A hidden failed name association may require Azure support to clear
later; it is not treated as a working or billable server without evidence.
Production expiry configuration must follow the newly selected name even if
allocation later fails.

## Alternatives considered

Waiting for Azure to release the old name has no promised completion time.
Deleting the resource group would also delete the five working resources and
is outside the approved scope. Deleting an invisible failed server may not
clear the stranded record and is not authorized by this decision. Opening an
Azure support request can address that metadata independently of the demo.

## Verify

Tests accept only exact suffix/region/name combinations, forward the distinct
target name, preserve existing storage and expiry, reject occupied target
names, and retain the bounded fallback and unsafe-state rejection cases.
Provisioning tests, both Bicep builds, application tests, typecheck, and build
must pass before new live allocation. Verify the production server variable
matches the selected name before each attempt. Actual deployment success still
requires migration, public health/demo, restricted storage connectivity, and
active expiry checks.
