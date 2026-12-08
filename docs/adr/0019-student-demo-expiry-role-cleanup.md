# ADR-0019: Keep student demo expiry permissions scoped to Contributor

## Status

Accepted

## Context

The deployment identity has Contributor access only to `rg-clientflow-demo`.
The expiry workflow can delete the billable application resources and the
user-assigned identity, but Contributor excludes
`Microsoft.Authorization/*/Delete`. It cannot remove its own role assignment.
Deleting a managed identity does not automatically delete its role assignments.
The current deploy spec promises both operations without granting the required
permission, so that cleanup contract cannot be fulfilled as written.

## Decision

Retain resource-group-scoped Contributor permissions. At expiry, the workflow
deletes the app, migration job, database, storage, environment, monitoring
workspace, and GitHub identity, then reports the remaining role assignment as
an explicit owner action. It does not attempt an unauthorized role deletion or
report that all Azure metadata has been removed. The schedule is disabled only
after successful billable-resource deletion, as in the existing workflow.

An Azure subscription owner or another authorized role administrator removes
the remaining assignment from the now-empty resource group. The runbook gives
the exact resource-group-scoped command and verification. No billing resource
is retained for this manual step, and no additional access is granted to
GitHub Actions. Existing deployment expiry and budget are preserved.

## Consequences

Billable-resource and identity removal remain automatic. Full metadata cleanup
requires an owner action. Deleting the identity prevents new authentication,
but previously issued access tokens can remain valid until their normal expiry;
the role assignment is not described as immediately revoked or harmless.

This proposal must be approved before the deploy spec, expiry workflow, and
runbook change. Application provisioning does not depend on that decision, but
expiry verification and declaring the deployment complete do.

## Alternatives considered

Granting Owner or role-administrator access to the deployment identity widens
permissions beyond the approved deployment design and is not selected.

A custom role or conditional delegation limited to deleting the identity's own
assignment could support automatic metadata cleanup, but requires a separately
reviewed authorization design and permission grant.

Ignoring the known authorization failure and claiming full cleanup is rejected.

## References

- [Contributor permissions](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/privileged#contributor)
- [Deleted identity role assignments and token lifetime](https://learn.microsoft.com/en-us/azure/role-based-access-control/role-assignments#role-assignments-with-identity-not-found)
