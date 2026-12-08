---
type: infrastructure
---
# Deploy — merges to main ship themselves

Shipping is a merge, not a ritual performed by someone who remembers the steps.

## Behavior

- CI builds the web app's image (the **only** place images are built) and
  pushes to GHCR. Contributor laptops never need docker.
- CI builds and pushes only for successful pushes to `main` or a manual run on
  `main`; the deploy job requires GitHub OIDC variables and checks the
  deployment expiry before touching Azure.
- The student demo's app resources are provisioned in West US 3 and PostgreSQL
  in Central US, with one explicitly selected Canada Central recovery attempt
  permitted only after a verified Central US capacity failure. Before creating resources, the provisioner checks the
  database region's B1ms capabilities, offer restriction, and available
  Burstable quota. Metadata success does not reserve allocation capacity.
- Bootstrap creates the workspace, environment, and `clientflow-web` using a
  Microsoft placeholder image, disabled ingress, and zero minimum replicas.
  The provisioner discovers outbound IPs on the app, not the environment,
  and accepts only a nonempty array of valid IPv4 addresses. It stops before
  database and storage creation if discovery fails. The application deployment
  replaces the placeholder in the same app and retains explicit firewall rules.
- The environment explicitly uses Standard workload-profiles mode with only
  the Consumption profile. Express is incompatible with migration jobs and
  revision-based traffic promotion. Recovery never falls back to Express's
  single-revision deployment to bypass these contracts.
- Normal provisioning refuses an existing resource group. The explicit
  `--resume-bootstrap` mode accepts only the expected West US 3 project group
  with an unexpired lifetime and its expected workspace, environment, and
  optional private placeholder app. Foreign, missing, unexpected, or already
  configured application resources stop recovery before writes. Recovery
  preserves the original expiry and requests fresh registry credentials.
- `--resume-application` accepts only a failed application deployment with the
  exact expected workspace, Standard Consumption environment, private bootstrap
  app, storage account, and GitHub identity, with no database or migration job.
  It validates names and expiry against the failed deployment's nonsecret
  parameters, verifies the existing storage allowlist and Contributor/federation
  configuration, and preserves existing resource names, storage data, keys,
  and expiry. PostgreSQL uses a distinct name derived from the validated storage
  suffix and target region (`-cus` or `-cac`) to avoid stranded location/name
  associations from failed allocations. Legacy and regional failed-record names
  must match their suffix and recorded region. The target name must be available.
  It skips bootstrap redeployment and requests fresh credentials. Unexpected or
  already configured application state stops recovery before writes.
- `--database-region` accepts only `centralus` (the default) or `canadacentral`.
  Canada Central requires application-resume mode, a failed Central US database
  operation with an approved capacity/SKU error, and all existing recovery
  checks. A failed Central US attempt cannot be repeated; a failed Canada
  Central attempt exhausts recovery. The script never loops through regions.
- On main: deploy workflow creates a new Azure Container Apps revision at 0%
  traffic → smoke-tests `GET /api/health` (must say `db: "ok"`) → promotes to
  100%. A failing smoke test means traffic never shifts.
- Classroom staging also verifies the shared login notice and test controls,
  submits the public developer credentials through HTTPS ingress, and confirms
  that session receives 404 from private developer administration before promotion.
- Secrets live in Container Apps settings; `.env.example` documents every
  variable; probes point at /api/health.
- The GHCR image package remains private. Provisioning prompts for a GitHub
  username and classic personal access token with `read:packages`, validates
  pull access before creating the resource group, and stores the token as a
  Container Apps secret for both the web app and migration job. The token is
  passed to Azure as a secure deployment parameter, never printed, and removed
  from temporary files when provisioning exits.
- CI publishes images with its scoped `GITHUB_TOKEN`; Azure pulls private
  images using the separately provisioned read-only package credential.
- Azure's production federation matches GitHub's immutable OIDC subject exactly:
  `repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production`,
  with the GitHub issuer and `api://AzureADTokenExchange` audience. Repository
  IDs come from GitHub's repository/OIDC configuration; no wildcard or name-only
  fallback broadens the intended repository's access. The same resource-group
  Contributor identity serves deployment and expiry.
- `PG_POOL_MAX=1` against the shared class Postgres — connection etiquette.
- A one-shot Container Apps Job applies migrations and upserts the fictional
  public preview business before the web revision is staged. That preview's
  contact form remains disabled and submissions return 404.
- The classroom project's main entry is `/`, redirecting signed-out visitors
  to `/login`. The dedicated student app sets `CLIENTFLOW_CLASSROOM_DEMO=1` and
  `CLIENTFLOW_DEMO_EXPIRES_AT` to its original expiry. Its production image and
  Secure cookies remain enabled; the expiring opt-in permits shared test login,
  fictional signup and CRM workflows. Ordinary production retains its existing
  authentication limits. See [hosted classroom demo](auth/hosted-classroom-demo.md).
  `/sites/clientflow-public-demo` remains a secondary public preview.
- The private main developer is bootstrapped separately with a one-time setup
  link; only that activated account can create developer accounts. Public test
  developers cannot manage accounts. See [developer account management](auth/developer-account-management.md).
- At expiry, the scheduled teardown removes the app, migration job, database,
  storage, monitoring workspace, environment, and GitHub identity. It disables
  its schedule after billable-resource deletion and reports the remaining role
  assignment for an Azure owner to remove. The empty resource group remains.
  Contributor cannot delete role assignments; no additional role-administration
  permission is granted. See [ADR-0019](../adr/0019-student-demo-expiry-role-cleanup.md).

## Migration recovery

- Each pending SQL migration and its `_migrations` entry commit in one
  transaction on the same connection. A failure rolls back both before retry.
- Historical SQL files retain their contents. The runner replaces their outer
  `BEGIN`/`COMMIT` wrapper at execution time so the ledger is inside the boundary.
- Only executable migrations belong in the migration directory. Untracked,
  redundant SQL drafts are preserved outside it; archiving a draft does not
  alter tracked migration history or existing database ledger entries.
- This prevents new unrecorded schema commits; it does not automatically repair
  a database already left inconsistent by an older runner.

## Error states

| Failure | What happens |
|---|---|
| broken env in a new revision | smoke fails; old revision keeps traffic |
| image build fails | CI red; nothing deploys |
| GHCR token lacks package read access | provisioning stops before creating the resource group |
| GHCR token expires or is revoked | future image pulls fail until the app and migration job credentials are updated |
| app outbound IPs are empty or invalid | provisioning stops before database and storage creation; firewalls are never widened |
| bootstrap recovery finds unexpected resources or expired tags | recovery stops before changing resources |
| PostgreSQL allocation fails after preflight | provisioning stops; only the explicitly approved and verified Canada Central capacity fallback is permitted after Central US; no tier upgrade occurs |

## Constraints & decisions

- GHCR, not ACR — GitHub currently provides free storage and bandwidth for
  Container registry images, including private images; this avoids adding an
  Azure registry to the approved cost estimate. See
  [GitHub Packages billing](https://docs.github.com/en/billing/concepts/product-billing/github-packages).
- The container image stays private; a read-only GHCR credential is stored only
  in Azure Container Apps secrets so the deployment does not depend on
  organization-wide public-package settings.
- Container Apps consumption, min replicas 0 (scale-to-zero is the default
  posture); anything needing always-on gets its own discussion.
- West US 3 is used because the Azure for Students subscription restricts
  provisioning in East US. PostgreSQL uses Central US because West US 3 rejects
  B1ms and North Central US lacks allocation capacity. Canada Central is the
  single bounded fallback. The demo retains B1ms and 32-GB storage;
  cross-region database calls add latency and can incur transfer usage. See
  [ADR-0021](../adr/0021-student-demo-bounded-region-recovery.md), which partially
  supersedes [ADR-0020](../adr/0020-student-demo-cross-region-database.md).
- Distinct database names follow
  [ADR-0022](../adr/0022-student-demo-regional-database-names.md). Before each
  approved attempt, the production `AZURE_POSTGRES_SERVER` variable targets the
  selected name so expiry can clean up any server created by that attempt.
- Database passwords retain 256 bits of random data and include uppercase,
  lowercase, and digits for Azure complexity requirements, using URI-safe
  characters so the generated PostgreSQL connection string remains valid.
- The worker deploys separately (as a Functions timer when precomputation
  arrives — an epic ticket, not part of the base deploy).
- First-time resource creation and the environment-variable names are in the
  [Azure student demo runbook](../runbooks/azure-student-demo.md).

## Verify

- `bash infra/tests/provision-validation.test.sh` rejects invalid egress
  addresses, foreign and expired bootstrap state, unexpected resources, and
  application configurations that must not be overwritten. It also runs the
  real application-resume path against a recording Azure CLI to check original
  expiry/name preservation, database-region forwarding, password complexity,
  and rejection of existing databases/jobs, changed firewall or identity
  configuration, and insufficient quota.
- Region-recovery tests reject unsupported or exhausted regions, nonterminal
  deployment records, and Canada fallback without a verified Central US
  capacity error. Both permitted targets preserve original names and expiry.
  Database names are the explicit exception: tests verify exact region/suffix
  mapping, occupied-name rejection, and preservation of existing storage names.
- Both Bicep templates build and `bash -n infra/provision.sh` passes. The Azure
  recovery drill resumes a workspace-and-environment bootstrap, preserves its
  expiry, obtains app egress addresses, and verifies database and storage
  connectivity under the explicit allowlists. Connectivity failures stop for
  review instead of enabling unrestricted access.
- Provisioning is complete only after production variables are configured,
  CI validates `/api/health`, classroom login controls, and the secondary public
  demo, and scheduled expiry is enabled. Live verification exercises developer
  and owner login, scoped CRM access, and private main-only account management.

- `pnpm --filter @project/db test` injects ledger failures into migrations with
  and without historical transaction wrappers, verifies rollback, and retries
  the full chain successfully.

- The broken-revision drill, run on purpose periodically.
- A one-line PR reaches the live URL in < 10 minutes, untouched by hands.
