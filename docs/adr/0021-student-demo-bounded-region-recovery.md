# ADR-0021: Bound student demo database recovery to two additional regions

## Status

Accepted

Partially supersedes ADR-0020's database-region selection and prohibition on
additional regional attempts. Its recovery, network, identity, expiry, and
completion requirements remain in force.

## Context

West US 3 rejected PostgreSQL B1ms with `SkuNotAvailable`. The subsequently
approved North Central US allocation passed capability, offer, and quota
checks but failed with `RegionalAllocationFailed`: insufficient compute
capacity. The verified resource group still contains only the five expected
West US 3 resources, with no database or migration job and a private placeholder
app. No customer database has been created.

The subscription also permits Central US, Canada Central, and Belgium Central.
Live read-only capability checks list B1ms, show `OfferRestricted` disabled,
and report eight unused Burstable vCores in each. These are eligibility checks,
not a reservation or evidence that an allocation will succeed.

Microsoft's USD retail API gives these database baselines for 720 compute
hours and 32 GB of standard storage, before student benefits:

| Region | B1ms per hour | Storage per GB-month | 30-day baseline |
| --- | ---: | ---: | ---: |
| Central US | $0.01921 | $0.13 | $17.99 |
| Canada Central | $0.0185 | $0.1265 | $17.37 |

Sources: [Microsoft retail pricing API](https://learn.microsoft.com/rest/api/cost-management/retail-prices/azure-retail-prices)
(`serviceName eq 'Azure Database for PostgreSQL'`, consumption prices, the
respective `armRegionName`), and [Azure for Students](https://azure.microsoft.com/en-us/free/students/).
The student offer lists 750 B1ms hours and 32 GB each of storage and backup
for eligible accounts. Benefits are not assumed when estimating the budget.

## Decision

Authorize one Central US allocation attempt, followed by at most one Canada
Central attempt if Central US ends in a confirmed capacity or SKU availability
failure and the full constrained recovery checks still pass. The operator
selects each region explicitly; the provisioner does not loop through regions.
No allocation is authorized until this proposal is approved.

Keep PostgreSQL 16, `Standard_B1ms`, 32 GB storage, seven-day local backups,
and disabled high availability. Keep all other resources in West US 3,
preserve the existing resource names and `2027-01-07T17:59:41Z` expiry, and
retain the $25 student-credit budget. The budget is an operating constraint,
not an Azure-enforced billing cap. Cross-region transfer, storage operations,
and logs consume the remaining headroom under light demo usage.

For an additional attempt:

- Require the previous application deployment to be terminally failed and
  its nonsecret record to match the original names, expiry, repository, and
  prior approved region. Validate all existing recovery checks before writes.
- Require no database server or migration job, exactly the expected five
  resources, the successful private placeholder app, the existing restricted
  storage firewall, and unchanged Contributor identity and production trust.
- Validate the explicitly selected region against only `centralus` and
  `canadacentral`; recheck its B1ms offer and unused quota before allocation.
- For the Canada Central fallback, additionally require the failed Central US
  deployment's provider error to be `RegionalAllocationFailed`,
  `AllocationFailed`, `ZonalAllocationFailed`, or `SkuNotAvailable`. Other
  failures stop for review. Any existing database or job stops recovery.
- Obtain registry credentials again through the hidden prompt and generate a
  new password only while the database remains absent. Preserve the existing
  firewall and identity scope; introduce no dependency or paid networking.
- Stop after either successful allocation or exhaustion of these two attempts.
  Belgium Central, larger tiers, region replacement of application resources,
  and broader network access require a separate decision.

Implementation updates `docs/specs/deploy.md`, the runbook, provisioner,
application template region allowlist, and recovery tests together after
human review of this proposal. Accepted ADRs and the landed postmortem remain
unchanged.

## Consequences

This keeps the existing app environment and managed service architecture while
giving the deployment two bounded opportunities for B1ms capacity. Canada
Central would place the demo database in Canada; application compute and blob
storage remain in the United States. Both placements add database latency and
potential transfer charges. Neither eligibility checks nor this approval can
guarantee that Azure allocates a server.

## Alternatives considered

Retrying North Central US later avoids a new location but has no promised
capacity date. Increasing the database tier raises the baseline and can change
student benefit eligibility. Belgium Central adds a more distant database
without evidence of available capacity, so it is outside this bounded recovery.

## Verify

Tests must reject unsupported regions, an ineligible Canada fallback error,
nonterminal deployment records, existing databases or jobs, and any altered
recovery state. Verify region forwarding and original-expiry preservation for
both allowed targets. Run provisioning tests, Bicep compilation, application
tests, typecheck, and build before live attempts. Record actual Azure outcomes;
metadata alone does not prove capacity.

On successful provisioning, run migrations and demo seed, verify database
health, the public demo, and storage access under the existing firewall, then
verify production variables and the active expiry workflow. Do not report
deployment complete until those checks pass. A failed capacity attempt does
not authorize deletion of existing resources or extension of the expiry.
