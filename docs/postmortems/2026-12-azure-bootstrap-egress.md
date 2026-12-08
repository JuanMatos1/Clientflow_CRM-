# Azure provisioning stopped after creating its bootstrap resources

**Reported:** first-time Azure student deployment drill · **Fix:** [PR #3](https://github.com/JuanMatos1/Clientflow_CRM-/pull/3) · **Spec:** `docs/specs/deploy.md`

## Report

On December 8, 2026, the provisioner accepted the GHCR credential, created
`clientflow-logs` and `clientflow-env`, then failed with
`jq: invalid JSON text passed to --argjson`. The database, storage account,
migration job, GitHub identity, and live website were not provisioned.

## Expected vs actual

The runbook said the provisioner would restrict database and storage ingress
to Container Apps egress addresses before creating the application resources.
Instead, discovery returned no JSON, and the provisioner reached parameter
construction with an empty value. Its existing-group refusal then prevented
a normal retry from the incomplete bootstrap.

The deploy spec also required a revision to be staged at zero traffic before
promotion and a one-shot migration job. The existing environment reported
Express mode, and Azure rejected bootstrap app creation with
`ExpressMultiRevisionModeNotSupported` during the recovery drill.

After the Standard environment and private app were successfully provisioned,
the actual PostgreSQL B1ms allocation returned `SkuNotAvailable` in West US 3.
The capabilities listing and unused regional quota did not guarantee an
allocation. Storage and the deployment identity had already been created by
independent template resources, while the database and migration job remained
absent. The human approved North Central US for PostgreSQL in ADR-0020.

The approved North Central US attempt passed recovery validation, regional
offer, and quota checks, but Azure returned `RegionalAllocationFailed`:
"We do not have sufficient capacity for the requested compute size in this
region." Recovery stopped without another region or tier attempt. The website
is not deployed; migration, public health, and storage connectivity checks
remain blocked by database allocation.

## Root cause

The script queried `properties.outboundIpAddresses` on the managed environment,
but that property belongs to the Container App. The guard checked only the
literal strings `null` and `[]`, not empty output or invalid JSON. No app
existed at discovery time, and no constrained resume path existed for the
resources already created.

The environment template did not explicitly select the mode needed by the
revision and migration-job contracts. The observed Express environment lacked
those capabilities; template compilation alone did not test them.

## The fix

Bootstrap stages the same web app with a Microsoft placeholder image, ingress
disabled, and zero minimum replicas, then discovers and validates app-level
IPv4 addresses. An explicit Standard Consumption environment configuration
preserves revision and migration-job support; guarded bootstrap recovery
preserves the original expiry and refuses unexpected resources or a configured
application.

Application recovery also verifies the failed deployment's nonsecret names,
original expiry, exact inventory, private app, storage firewall, and existing
GitHub trust before reusing the partial application state. Only PostgreSQL
changes region; no automatic larger tier or additional fallback is selected.
Database password generation includes the character classes required by Azure
while retaining 256 bits of random data.

## Why our defenses missed it

The previous checks proved shell and Bicep syntax, the PostgreSQL SKU query,
and application CI. They did not exercise the full first-time Azure drill,
invalid egress responses, or an incomplete-bootstrap retry. Image publication
and a deploy job that reports missing configuration do not prove a live
deployment succeeded.

## What changed beyond the fix

The deploy spec and runbook describe app-level egress discovery, explicit
environment mode, constrained recovery, and expiry preservation. CI runs the
real provisioner against a recording mock Azure CLI: empty, malformed, and
invalid egress responses cannot reach application deployment, and valid app
IPs reach the firewall parameter unchanged. Validation tests also reject
expired or foreign bootstrap state and configured applications.

Application-resume tests additionally reject existing databases and jobs,
changed storage or identity configuration, insufficient quota, and altered
expiry or names. Static expiry-permission review found that Contributor cannot
delete its own role assignment; the approved ADR-0019 keeps permissions narrow
and makes that metadata cleanup an explicit owner action.

The recovery drill must verify live database and storage connectivity under
the existing allowlists and confirm scheduled expiry before deployment is
reported complete. Failed connectivity does not permit widening a firewall.
