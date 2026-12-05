#!/usr/bin/env bash
set -euo pipefail

readonly subscription_name="Azure for Students"
readonly resource_group="rg-clientflow-demo"
readonly location="eastus"
readonly workspace_name="clientflow-logs"
readonly environment_name="clientflow-env"
readonly container_app_name="clientflow-web"
readonly migration_job_name="clientflow-migrate"
readonly github_identity_name="clientflow-github"
readonly github_repository="muhammedsanusi-oss/Clientflow_CRM-"
readonly image="${1:-ghcr.io/muhammedsanusi-oss/clientflow-crm:latest}"

az account set --subscription "$subscription_name"
subscription_id=$(az account show --query id -o tsv)
group_exists=$(az group exists --name "$resource_group")
if [[ "$group_exists" == "true" ]]; then
  echo "Resource group $resource_group already exists; refusing to create duplicate student resources." >&2
  exit 1
fi

expires_on=$(date -u -d '+30 days' +'%Y-%m-%dT%H:%M:%SZ')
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

sku=$(az postgres flexible-server list-skus --location "$location" \
  --query "[?name=='Standard_B1ms'].name | [0]" -o tsv)
if [[ "$sku" != "Standard_B1ms" ]]; then
  echo "Standard_B1ms PostgreSQL is unavailable in $location; no project resources were created." >&2
  exit 1
fi

az group create \
  --name "$resource_group" \
  --location "$location" \
  --tags project=clientflow purpose=temporary-student-demo expiresOn="$expires_on" \
  --output none

az deployment group create \
  --name clientflow-bootstrap \
  --resource-group "$resource_group" \
  --template-file infra/bootstrap.bicep \
  --parameters \
    location="$location" \
    workspaceName="$workspace_name" \
    environmentName="$environment_name" \
    expiresOn="$expires_on" \
  --only-show-errors \
  --output none

outbound_ips=$(az containerapp env show \
  --name "$environment_name" \
  --resource-group "$resource_group" \
  --query properties.outboundIpAddresses \
  --output json)
if [[ "$outbound_ips" == "null" || "$outbound_ips" == "[]" ]]; then
  echo "Azure did not provide Container Apps outbound IPs; stopping before database and storage creation." >&2
  exit 1
fi

database_admin_password=$(openssl rand -hex 32)
parameters_file=$(mktemp)
chmod 600 "$parameters_file"
trap 'rm -f "$parameters_file"; unset database_admin_password' EXIT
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
  --arg databaseAdminPassword "$database_admin_password" \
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
      "expiresOn": { "value": $expiresOn },
      "githubRepository": { "value": $githubRepository }
    }
  }' > "$parameters_file"
unset database_admin_password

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
