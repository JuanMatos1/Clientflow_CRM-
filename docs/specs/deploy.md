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
- The student demo is provisioned in West US 3. Before creating the resource
  group, the provisioner confirms `Standard_B1ms` is present in the nested
  PostgreSQL flexible-server SKU capabilities for that region.
- On main: deploy workflow creates a new Azure Container Apps revision at 0%
  traffic → smoke-tests `GET /api/health` (must say `db: "ok"`) → promotes to
  100%. A failing smoke test means traffic never shifts.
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
- `PG_POOL_MAX=1` against the shared class Postgres — connection etiquette.
- A one-shot Container Apps Job applies migrations and upserts the fictional
  public demo business before the web revision is staged. The demo has no user
  or CRM records; its contact form is disabled and submissions return 404.
- The public showcase URL is `/sites/clientflow-public-demo`. Production login
  and signup remain unavailable until the auth spec's production prerequisites
  are implemented.
- At expiry, the scheduled teardown removes the app, migration job, database,
  storage, monitoring workspace, environment, GitHub identity, and its
  resource-group role assignment, then disables its own schedule. It leaves the
  empty resource group because deleting resource groups would require broader
  subscription-level access.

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
  provisioning in East US; the demo retains its Burstable B1ms tier and
  32-GB database storage.
- The worker deploys separately (as a Functions timer when precomputation
  arrives — an epic ticket, not part of the base deploy).
- First-time resource creation and the environment-variable names are in the
  [Azure student demo runbook](../runbooks/azure-student-demo.md).

## Verify

- `pnpm --filter @project/db test` injects ledger failures into migrations with
  and without historical transaction wrappers, verifies rollback, and retries
  the full chain successfully.

- The broken-revision drill, run on purpose periodically.
- A one-line PR reaches the live URL in < 10 minutes, untouched by hands.
