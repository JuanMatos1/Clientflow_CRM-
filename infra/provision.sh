#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/lib/provision-validation.sh"

resume_bootstrap=false
if [[ "${1:-}" == "--resume-bootstrap" ]]; then
  resume_bootstrap=true
  shift
fi
if (( $# > 1 )); then
  echo 'Usage: bash infra/provision.sh [--resume-bootstrap] [image]' >&2
  exit 1
fi

readonly subscription_name="Azure for Students"
readonly resource_group="rg-clientflow-demo"
readonly location="westus3"
readonly workspace_name="clientflow-logs"
readonly environment_name="clientflow-env"
readonly container_app_name="clientflow-web"
readonly migration_job_name="clientflow-migrate"
readonly github_identity_name="clientflow-github"
readonly github_repository="JuanMatos1/Clientflow_CRM-"
readonly image="${1:-ghcr.io/juanmatos1/clientflow-crm:latest}"

az account set --subscription "$subscription_name"
subscription_id=$(az account show --query id -o tsv)
group_exists=$(az group exists --name "$resource_group")
if [[ "$group_exists" == "true" ]]; then
  if [[ "$resume_bootstrap" != "true" ]]; then
    echo "Resource group $resource_group already exists; use --resume-bootstrap only for a verified incomplete bootstrap." >&2
    exit 1
  fi
  group_json=$(az group show --name "$resource_group" --output json)
  if ! valid_bootstrap_group "$group_json" "$(date -u +%s)"; then
    echo 'Recovery requires the expected project group, region, and unexpired 30-day lifetime.' >&2
    exit 1
  fi
  expires_on=$(jq -r '.tags.expiresOn' <<< "$group_json")
  resources_json=$(az resource list --resource-group "$resource_group" --output json)
  if ! valid_bootstrap_resources "$resources_json" "$expires_on"; then
    echo 'Recovery found missing, foreign, or unexpected resources; no resources were changed.' >&2
    exit 1
  fi
  if jq -e 'any(.[]; .name == "clientflow-web")' >/dev/null <<< "$resources_json"; then
    bootstrap_app=$(az containerapp show --name "$container_app_name" --resource-group "$resource_group" --output json)
    if ! valid_bootstrap_app "$bootstrap_app"; then
      echo 'Recovery refuses to overwrite an app that is not the private bootstrap placeholder.' >&2
      exit 1
    fi
  fi
elif [[ "$resume_bootstrap" == "true" ]]; then
  echo 'Recovery requires an existing incomplete bootstrap; use normal provisioning for a new group.' >&2
  exit 1
else
  expires_on=$(date -u -d '+30 days' +'%Y-%m-%dT%H:%M:%SZ')
fi

suffix=$(openssl rand -hex 4)
postgres_server_name="clientflow-pg-${suffix}"
storage_account_name="clientflowdemo${suffix}"
database_admin_login="clientflowadmin"

providers=(
  Microsoft.App
  Microsoft.Authorization
  Microsoft.DBforPostgreSQL
  Microsoft.Insights
  Microsoft.ManagedIdentity
  Microsoft.OperationalInsights
  Microsoft.Storage
)

for provider in "${providers[@]}"; do
  az provider register --namespace "$provider" --output none
done

registered=false
for attempt in $(seq 1 60); do
  pending=false
  for provider in "${providers[@]}"; do
    state=$(az provider show --namespace "$provider" --query registrationState -o tsv)
    if [[ "$state" != "Registered" ]]; then
      pending=true
    fi
  done
  if [[ "$pending" == "false" ]]; then
    registered=true
    break
  fi
  sleep 10
done
if [[ "$registered" != "true" ]]; then
  echo "Azure resource providers did not finish registering within 10 minutes." >&2
  exit 1
fi

sku_available=$(az postgres flexible-server list-skus --location "$location" \
  --query "contains([0].supportedServerEditions[].supportedServerSkus[].name, 'Standard_B1ms')" \
  -o tsv)
if [[ "$sku_available" != "true" ]]; then
  echo "Standard_B1ms PostgreSQL is unavailable in $location; no project resources were created." >&2
  exit 1
fi

ghcr_username=""
ghcr_read_token=""
ghcr_token_file=""
ghcr_netrc_file=""
database_password_file=""
parameters_file=""
database_admin_password=""
cleanup() {
  for file in "$ghcr_token_file" "$ghcr_netrc_file" "$database_password_file" "$parameters_file"; do
    if [[ -n "$file" ]]; then
      rm -f -- "$file"
    fi
  done
  unset ghcr_read_token database_admin_password
}
trap cleanup EXIT

read -r -p "GitHub username with access to the private GHCR image: " ghcr_username
read -r -s -p "GitHub classic PAT with read:packages: " ghcr_read_token
printf '\n'
if [[ -z "$ghcr_username" || -z "$ghcr_read_token" ]]; then
  echo "A GitHub username and read:packages token are required to pull the private image." >&2
  exit 1
fi

ghcr_token_file=$(mktemp)
ghcr_netrc_file=$(mktemp)
chmod 600 "$ghcr_token_file" "$ghcr_netrc_file"
printf '%s' "$ghcr_read_token" > "$ghcr_token_file"
printf 'machine ghcr.io login %s password %s\n' "$ghcr_username" "$ghcr_read_token" > "$ghcr_netrc_file"
unset ghcr_read_token

if ! curl --fail --silent --show-error --basic --netrc-file "$ghcr_netrc_file" \
  'https://ghcr.io/token?service=ghcr.io&scope=repository:juanmatos1/clientflow-crm:pull' \
  | jq -e '.token | strings | length > 0' >/dev/null; then
  echo "GHCR credentials cannot pull ghcr.io/juanmatos1/clientflow-crm; check package access and the read:packages scope." >&2
  exit 1
fi
rm -f -- "$ghcr_netrc_file"
ghcr_netrc_file=""

if [[ "$resume_bootstrap" != "true" ]]; then
  az group create \
    --name "$resource_group" \
    --location "$location" \
    --tags project=clientflow purpose=temporary-student-demo expiresOn="$expires_on" \
    --output none
fi

az deployment group create \
  --name clientflow-bootstrap \
  --resource-group "$resource_group" \
  --template-file infra/bootstrap.bicep \
  --parameters \
    location="$location" \
    workspaceName="$workspace_name" \
    environmentName="$environment_name" \
    containerAppName="$container_app_name" \
    expiresOn="$expires_on" \
  --only-show-errors \
  --output none

outbound_ips=""
for attempt in $(seq 1 30); do
  outbound_ips=$(az containerapp show \
    --name "$container_app_name" \
    --resource-group "$resource_group" \
    --query properties.outboundIpAddresses \
    --output json) || outbound_ips=""
  if valid_outbound_ips "$outbound_ips"; then
    break
  fi
  sleep 10
done
if ! valid_outbound_ips "$outbound_ips"; then
  echo "Azure did not provide valid app outbound IPv4 addresses within 5 minutes; stopping before database and storage creation." >&2
  exit 1
fi

database_admin_password=$(openssl rand -hex 32)
database_password_file=$(mktemp)
printf '%s' "$database_admin_password" > "$database_password_file"
unset database_admin_password
parameters_file=$(mktemp)
chmod 600 "$parameters_file"
chmod 600 "$database_password_file"
jq -n \
  --arg location "$location" \
  --arg environmentName "$environment_name" \
  --argjson environmentOutboundIpAddresses "$outbound_ips" \
  --arg containerAppName "$container_app_name" \
  --arg migrationJobName "$migration_job_name" \
  --arg postgresServerName "$postgres_server_name" \
  --arg storageAccountName "$storage_account_name" \
  --arg githubIdentityName "$github_identity_name" \
  --arg image "$image" \
  --arg databaseAdminLogin "$database_admin_login" \
  --rawfile databaseAdminPassword "$database_password_file" \
  --arg ghcrUsername "$ghcr_username" \
  --rawfile ghcrPullToken "$ghcr_token_file" \
  --arg expiresOn "$expires_on" \
  --arg githubRepository "$github_repository" \
  '{
    "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
    "contentVersion": "1.0.0.0",
    "parameters": {
      "location": { "value": $location },
      "environmentName": { "value": $environmentName },
      "environmentOutboundIpAddresses": { "value": $environmentOutboundIpAddresses },
      "containerAppName": { "value": $containerAppName },
      "migrationJobName": { "value": $migrationJobName },
      "postgresServerName": { "value": $postgresServerName },
      "storageAccountName": { "value": $storageAccountName },
      "githubIdentityName": { "value": $githubIdentityName },
      "image": { "value": $image },
      "databaseAdminLogin": { "value": $databaseAdminLogin },
      "databaseAdminPassword": { "value": $databaseAdminPassword },
      "ghcrUsername": { "value": $ghcrUsername },
      "ghcrPullToken": { "value": $ghcrPullToken },
      "expiresOn": { "value": $expiresOn },
      "githubRepository": { "value": $githubRepository }
    }
  }' > "$parameters_file"
rm -f -- "$database_password_file" "$ghcr_token_file"
database_password_file=""
ghcr_token_file=""
unset ghcr_username

outputs=$(az deployment group create \
  --name clientflow-application \
  --resource-group "$resource_group" \
  --template-file infra/application.bicep \
  --parameters "@$parameters_file" \
  --only-show-errors \
  --query properties.outputs \
  --output json)

printf 'Provisioning succeeded. Configure these GitHub production environment variables:\n'
printf 'AZURE_CLIENT_ID=%s\n' "$(jq -r '.githubClientId.value' <<< "$outputs")"
printf 'AZURE_TENANT_ID=%s\n' "$(jq -r '.githubTenantId.value' <<< "$outputs")"
printf 'AZURE_SUBSCRIPTION_ID=%s\n' "$subscription_id"
printf 'AZURE_RESOURCE_GROUP=%s\n' "$resource_group"
printf 'AZURE_CONTAINER_APP=%s\n' "$container_app_name"
printf 'AZURE_MIGRATION_JOB=%s\n' "$(jq -r '.migrationJobName.value' <<< "$outputs")"
printf 'AZURE_POSTGRES_SERVER=%s\n' "$postgres_server_name"
printf 'AZURE_STORAGE_ACCOUNT=%s\n' "$(jq -r '.storageAccountName.value' <<< "$outputs")"
printf 'AZURE_ENVIRONMENT=%s\n' "$environment_name"
printf 'AZURE_WORKSPACE=%s\n' "$workspace_name"
printf 'AZURE_GITHUB_IDENTITY=%s\n' "$github_identity_name"
printf 'AZURE_ROLE_ASSIGNMENT_NAME=%s\n' "$(jq -r '.githubRoleAssignmentName.value' <<< "$outputs")"
printf 'AZURE_EXPIRES_AT=%s\n' "$(jq -r '.expiresOn.value' <<< "$outputs")"
printf 'Public application origin: %s\n' "$(jq -r '.containerAppUrl.value' <<< "$outputs")"
printf 'Public demo route: %s/sites/clientflow-public-demo\n' "$(jq -r '.containerAppUrl.value' <<< "$outputs")"
