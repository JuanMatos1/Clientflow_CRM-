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
   does not already exist, and the PostgreSQL SKU is available in West US 3:

   ```bash
   az account set --subscription "Azure for Students"
   az account show --query "{subscription:name,state:state}" -o table
   az group exists --name rg-clientflow-demo
   az postgres flexible-server list-skus --location westus3 \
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
   refuses to reuse an existing `rg-clientflow-demo` group. It registers the
   required resource providers, verifies the West US 3 `Standard_B1ms`
   PostgreSQL SKU from the server-edition capability response, creates the
   group and base environment, restricts database and storage ingress to the
   Container Apps environment egress addresses, and creates the PostgreSQL
   server, storage account, app, migration job, and GitHub OIDC identity. The
   registry token and generated database password are stored as Container Apps
   secrets; neither is printed. Temporary credential files are removed when
   the script exits.

4. Use the script's output to create the GitHub `production` environment and
   set the listed `AZURE_*` values as **environment variables** for
   `JuanMatos1/Clientflow_CRM-`. No Azure client secret or database
   password belongs in GitHub.
5. Run the `CI` workflow manually on `main`. It publishes the current image,
   applies migrations and the public demo seed, stages the revision at 0%,
   checks `/api/health` and the demo page, then promotes healthy traffic.

The GHCR token is used only by Azure to pull the private image; GitHub Actions
continues publishing with its repository-scoped `GITHUB_TOKEN`. If the PAT is
revoked or expires before teardown, update the registry credentials on both
the Container App and migration job before deploying another image.

The public sample site is
`https://<container-app-fqdn>/sites/clientflow-public-demo`. It uses fictional
Contact-template content and its contact form is disabled. The CRM login is
not a production account system; see the [auth spec](../specs/auth.md).

## Expiry

The `Expire Azure student demo` workflow checks the UTC expiry daily. At or
after the recorded 30-day expiry, it deletes the app, migration job, database,
storage account, Container Apps environment, monitoring workspace, GitHub
identity, and its resource-group role assignment, then disables its own
schedule. The empty resource group remains because the deployment identity is
not granted subscription-level permissions.
