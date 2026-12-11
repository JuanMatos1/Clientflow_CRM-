# First-time Azure student demo deployment

The deployment uses a dedicated resource group and a GitHub Actions
user-assigned identity scoped only to that group. PostgreSQL is the paid
baseline; the deployment expires 30 days after provisioning and the scheduled
workflow removes its Azure resources and data.

## Provision once

1. After CI publishes the first image, create a **classic** GitHub personal
   access token with only the `read:packages` scope, using an account that can
   read the private `clientflow-crm` package. Authorize the token for the
   organization if GitHub requires SSO. Choose an expiration that covers the
   demo's 30-day lifetime. Do not paste the token into chat or commit it.
2. In Azure Portal, open Bash Cloud Shell and select the **Azure for Students**
   subscription.
   Before provisioning, verify the subscription is enabled, the resource group
   does not already exist, and the PostgreSQL SKU is available in Central US:

   ```bash
   az account set --subscription "Azure for Students"
   az account show --query "{subscription:name,state:state}" -o table
   az group exists --name rg-clientflow-demo
   az postgres flexible-server list-skus --location centralus \
     --query "contains([0].supportedServerEditions[].supportedServerSkus[].name, 'Standard_B1ms')" \
     -o tsv
   ```

   Continue only if the subscription is enabled, the group check returns
   `false`, the SKU check returns `true`, and the subscription's quotas and
   approved cost limit are clear. A blocked region or quota requires stopping
   and resolving the restriction before creating resources.
3. Clone the public repository and run the provisioning script:

   ```bash
   git clone https://github.com/JuanMatos1/Clientflow_CRM-.git
   cd Clientflow_CRM-
   bash infra/provision.sh
   ```

   The script prompts for the GitHub username and token without echoing the
   token, then validates pull access before creating the resource group. It
   refuses to reuse an existing `rg-clientflow-demo` group in normal mode. It
   registers the required resource providers, verifies the Central US
   `Standard_B1ms` PostgreSQL capability, offer restriction, and Burstable quota,
   creates the
   group, base environment, and a zero-minimum-replica placeholder app with
   ingress disabled. It reads the app's outbound IPv4 addresses, restricts
   database and storage ingress to those addresses, and creates the PostgreSQL
   server, storage account, migration job, and GitHub OIDC identity while
   replacing the placeholder with the real application. Missing or malformed
   egress addresses stop provisioning before database and storage creation. The
   registry token and generated database password are stored as Container Apps
   secrets; neither is printed. Temporary credential files are removed when
   the script exits.

4. Use the script's output to create the GitHub `production` environment and
   set the listed `AZURE_*` values as **environment variables** for
   `JuanMatos1/Clientflow_CRM-`. No Azure client secret or database
   password belongs in GitHub.
5. Run the `CI` workflow manually on `main`. It publishes the current image,
   applies migrations and the public demo seed, stages the revision at 0%,
   checks `/api/health`, classroom login controls and the secondary public demo,
   then promotes healthy traffic.

The project entry is `https://<container-app-fqdn>/login` (or the origin root,
which redirects signed-out visitors there). The student Container App uses
`CLIENTFLOW_CLASSROOM_DEMO=1` and `CLIENTFLOW_DEMO_EXPIRES_AT` matching its
original `AZURE_EXPIRES_AT`; it still runs the production image with Secure
cookies. Missing/invalid/expired classroom policy does not enable test accounts
or self-registration. A configured expired policy rejects all private classroom sessions.

Before activation, verify the database contains only intended fictional demo
records and the explicitly provisioned private main account; stop for review
if unrelated users or CRM records exist. Do not copy local data or `.env` files.
Use the displayed developer/owner test controls to exercise dashboards, scoped
CRM records, and website examples. Website creation is developer-only; the request page collects fictional
contact details without creating an account or website. The shared notice applies to public test accounts;
they cannot administer developer accounts.

Bootstrap the private main independently through
[main developer setup](main-developer-setup.md). The main account holder chooses
their password from the private setup link and then uses Developer accounts to
onboard teammates. Keep setup fragments out of public CI logs and repository
files. Verify both roles, one synthetic CRM write/read, main-only administration,
storage access, and the unchanged expiry before declaring the deployment ready.

The GHCR token is used only by Azure to pull the private image; GitHub Actions
continues publishing with its repository-scoped `GITHUB_TOKEN`. If the PAT is
revoked or expires before teardown, update the registry credentials on both
the Container App and migration job before deploying another image.

The secondary public sample site is
`https://<container-app-fqdn>/sites/clientflow-public-demo`. It uses fictional
Contact-template content and its contact form is disabled. The CRM login is
not a production account system; see the [auth spec](../specs/auth.md) and
[hosted classroom contract](../specs/auth/hosted-classroom-demo.md).

## Recover an incomplete bootstrap

If provisioning stops after creating only `clientflow-logs`, `clientflow-env`,
and optionally the private placeholder `clientflow-web`, update the checkout to
the reviewed provisioning fix and run:

```bash
bash infra/provision.sh --resume-bootstrap
```

Recovery verifies the exact resource names and types, region, project tags,
and original unexpired lifetime before changing anything. An existing app must
still use the Microsoft placeholder with ingress disabled, no registry or
application secrets, and zero minimum replicas. Unexpected resources or an
already configured app require investigation; do not delete or overwrite them
to force recovery. The original expiry remains unchanged. Enter the registry
credential again at the hidden prompt; failed-run temporary credentials are
removed and are not recovered from history.

After recovery, complete the production variable and CI steps above. Confirm
the `Expire Azure student demo` workflow is enabled and all expiry variables
are present; a bootstrap alone does not enable automatic cleanup. Check the
public demo and database health, and verify storage access under the existing
firewall rules. If restricted connectivity fails, stop for review rather than
opening database or storage ingress.

The bootstrap template explicitly requests Standard workload-profiles mode
with only the Consumption profile. If Azure rejects correction of an existing
Express environment, stop and review environment replacement; do not switch
the application to single-revision mode or remove the migration job. Deleting
an existing environment requires separate approval after its resources and
data have been inventoried.

## Recover a failed database allocation

A capabilities or quota preflight is not an allocation guarantee. If the
application deployment fails before creating PostgreSQL and the migration job,
the explicitly reviewed recovery path is:

```bash
bash infra/provision.sh --resume-application --database-region centralus
```

This mode requires the original workspace, Standard Consumption environment,
private bootstrap app, storage account, and GitHub identity to match the failed
deployment's nonsecret parameters and original expiry. It verifies the storage
firewall and GitHub federation/Contributor assignment and refuses any existing
database, migration job, configured app, or unexpected resource. It does not
delete resources or data, reset storage keys, or widen identity permissions.
Fresh credentials are entered through the hidden prompt.

Before an approved attempt, set the production `AZURE_POSTGRES_SERVER` variable
to the selected regional database name and verify its value. For the existing
`clientflowdemod4f671d6` storage account, Central US uses
`clientflow-pg-d4f671d6-cus`; the conditional Canada fallback uses
`clientflow-pg-d4f671d6-cac`. Only the database name changes; all existing
resource names remain unchanged. The script derives this suffix from validated
storage state, validates the prior database name against its recorded region,
and checks target-name availability. See
[ADR-0022](../adr/0022-student-demo-regional-database-names.md).

```bash
gh variable set AZURE_POSTGRES_SERVER --env production \
  --repo JuanMatos1/Clientflow_CRM- --body clientflow-pg-d4f671d6-cus
gh variable list --env production --repo JuanMatos1/Clientflow_CRM-
```

Before the Canada fallback, verify the Central US server is absent, then set
and verify the variable with the `-cac` name instead. Do not delete resources
to clear a stranded name/location association. If Azure reports
`InvalidResourceLocation` while direct server lookup returns `ResourceNotFound`,
the regional-name strategy avoids reusing that identity; such a validation
failure is not evidence of a completed database allocation.

Only PostgreSQL is allocated in Central US; all other resources remain in
West US 3. B1ms, 32-GB storage, the $25 student-credit budget, and original expiry
remain unchanged. See [ADR-0021](../adr/0021-student-demo-bounded-region-recovery.md).
Central US recovery accepts only a failed prior West US 3 or North Central US
record (including the legacy record without a database-location parameter).

If the Central US database operation fails with `RegionalAllocationFailed`,
`AllocationFailed`, `ZonalAllocationFailed`, or `SkuNotAvailable`, the approved
single fallback is:

```bash
bash infra/provision.sh --resume-application --database-region canadacentral
```

The script reads the failed database operation from Azure and repeats every
inventory, private-app, firewall, identity, expiry, offer, and quota check.
No database or migration job may exist. Canada Central places the demo database
in Canada; the other resources remain in the United States. Any other failure
stops for review. There is no automatic region loop or tier upgrade, Central US
cannot be repeated after its allocation fails, and a failed Canada Central
attempt exhausts this approval. Do not remove resources to force a guard to pass.
Complete the same connectivity, site, production-variable, and expiry checks
after successful recovery.

## Repair an immutable GitHub OIDC subject mismatch

If Azure login returns `AADSTS700213`, compare the reported subject with
`gh api repos/JuanMatos1/Clientflow_CRM-/actions/oidc/customization/sub` and the
repository's numeric IDs. This repository uses immutable subjects, so the
expected production subject is
`repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production`.
The legacy name-only subject does not match. See
[GitHub's OIDC reference](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims).

As the Azure owner, update only the existing production credential:

```bash
az identity federated-credential update --resource-group rg-clientflow-demo \
  --identity-name clientflow-github --name github-production \
  --issuer https://token.actions.githubusercontent.com \
  --audiences api://AzureADTokenExchange \
  --subject 'repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production' \
  --output none
```

Verify the exact subject, issuer, and audience, then rerun the failed deployment
job. Do not alter GitHub's subject format, add wildcards, create another identity,
or expand its Contributor scope. The same correction restores expiry login.

## Expiry

The `Expire Azure student demo` workflow checks the UTC expiry daily. At or
after the recorded 30-day expiry, it deletes the app, migration job, database,
storage account, Container Apps environment, monitoring workspace, GitHub
identity. It disables its schedule after billable-resource deletion and reports
the remaining role assignment as an owner action. The empty resource group
remains; GitHub retains only Contributor permissions and cannot remove role
assignments. See [ADR-0019](../adr/0019-student-demo-expiry-role-cleanup.md).

After the workflow completes, sign in as an Azure owner or authorized role
administrator. Use the assignment name from the production
`AZURE_ROLE_ASSIGNMENT_NAME` variable or the workflow's owner-cleanup message:

```bash
az account set --subscription "Azure for Students"
az resource list --resource-group rg-clientflow-demo --output table
az role assignment delete \
  --name "<AZURE_ROLE_ASSIGNMENT_NAME>" \
  --scope "/subscriptions/<AZURE_SUBSCRIPTION_ID>/resourceGroups/rg-clientflow-demo"
az role assignment list \
  --scope "/subscriptions/<AZURE_SUBSCRIPTION_ID>/resourceGroups/rg-clientflow-demo" \
  --fill-principal-name false \
  --query "[?name=='<AZURE_ROLE_ASSIGNMENT_NAME>'].name" --output json
```

The resource list must be empty and the final assignment query must return
`[]` before reporting full resource and metadata cleanup. Deleting the identity
prevents new authentication, but existing tokens can remain valid until expiry.
