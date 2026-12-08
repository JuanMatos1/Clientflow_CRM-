# Failed PostgreSQL allocation retained a database name/location association

**Reported:** December 8, 2026 regional recovery drill · **Fix:** [PR #4](https://github.com/JuanMatos1/Clientflow_CRM-/pull/4) · **Spec:** `docs/specs/deploy.md`

## Report

The approved Central US recovery stopped during validation with
`InvalidResourceLocation`: `clientflow-pg-d4f671d6` already belonged to North
Central US. Direct PostgreSQL GET returned `ResourceNotFound`; resource and
server inventories contained no database. The application deployment record
remained the failed North Central US allocation. Central US did not reach
allocation, and Canada fallback was not attempted.

## Expected vs actual

Recovery preserved the failed database name while changing only its region.
The guard correctly required an absent server, but Azure retained a name/location
association invisible in the resource inventory. Absence did not make that
identity reusable in another region.

## Root cause

The recovery design coupled the new regional allocation to the prior failed
resource identity. Eligibility checks and template compilation could not detect
the stranded Azure validation state before the actual request.

## The fix

Approved ADR-0022 gives each approved region a deterministic distinct database
name derived from the validated existing storage suffix. The provisioner
validates legacy and regional failed-record names, checks target availability,
and retains the full absent-database/private-app/firewall/identity/expiry guards.
Production expiry variables target the new name before allocation. Existing
resources are not deleted to clear the failed association.

## Why our defenses missed it

The recording Azure CLI covered malformed or unsafe recovery state and
capacity failures, but modeled resource absence as sufficient to reuse the
original database identity. A failed real provider allocation retained state
outside that model. SKU and quota metadata never guaranteed allocation.

## What changed beyond the fix

The spec and runbook document regional naming, availability preflight, and
cleanup-variable ordering. Recovery tests verify suffix/region/name mapping,
occupied target rejection, and unchanged existing storage and expiry. The
approved Central US then conditional Canada sequence remains bounded; a name
conflict does not authorize deletion, broader ingress, another region, or tier.
