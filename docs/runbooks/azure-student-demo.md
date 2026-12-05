# First-time Azure student demo deployment

The deployment uses a dedicated resource group and a GitHub Actions
user-assigned identity scoped only to that group. PostgreSQL is the paid
baseline; the deployment expires 30 days after provisioning and the scheduled
workflow removes its Azure resources and data.

## Provision once

1. After CI publishes the first image, set the `clientflow-crm` GHCR package
   visibility to **Public** in its [package settings](https://github.com/orgs/muhammedsanusi-oss/packages/container/clientflow-crm/settings)
   so Azure can pull it without registry credentials.
2. In Azure Portal, open Bash Cloud Shell and select the **Azure for Students**
   subscription.
3. Clone the public repository and run the provisioning script:

   ```bash
   git clone https://github.com/muhammedsanusi-oss/Clientflow_CRM-.git
   cd Clientflow_CRM-
   bash infra/provision.sh
   ```

   The script refuses to reuse an existing `rg-clientflow-demo` group. It
   registers the required resource providers, verifies the East US PostgreSQL
   SKU, creates the group and base environment, restricts database and storage
   ingress to the Container Apps environment egress addresses, and creates the
   PostgreSQL server, storage account, app, migration job, and GitHub OIDC
   identity. It prints no database password.

4. Use the script's output to create the GitHub `production` environment and
   set the listed `AZURE_*` values as **environment variables** for
   `muhammedsanusi-oss/Clientflow_CRM-`. No Azure client secret or database
   password belongs in GitHub.
5. Run the `CI` workflow manually on `main`. It publishes the current image,
   applies migrations and the public demo seed, stages the revision at 0%,
   checks `/api/health` and the demo page, then promotes healthy traffic.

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
