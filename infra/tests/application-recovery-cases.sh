#!/usr/bin/env bash
# Sourced by provision-validation.test.sh after its recording Azure CLI setup.
export AZ_TEST_MODE=application AZ_TEST_RESPONSE='["20.1.2.3"]'
export AZ_TEST_GROUP="$temporary/group.json" AZ_TEST_RESOURCES="$temporary/resources.json"
export AZ_TEST_FAILED="$temporary/failed.json" AZ_TEST_APP="$temporary/app.json"
export AZ_TEST_ENVIRONMENT="$temporary/environment.json" AZ_TEST_STORAGE="$temporary/storage.json"
export AZ_TEST_IDENTITY="$temporary/identity.json" AZ_TEST_FEDERATION="$temporary/federation.json"
export AZ_TEST_ROLES="$temporary/roles.json" AZ_TEST_SERVERS="$temporary/servers.json" AZ_TEST_JOBS="$temporary/jobs.json"
printf '%s' "$group" > "$AZ_TEST_GROUP"
jq --arg expiry "$expires" '. + [
  {name:"clientflowdemoaabbccdd",type:"Microsoft.Storage/storageAccounts",location:"westus3",tags:{project:"clientflow",expiresOn:$expiry}},
  {name:"clientflow-github",type:"Microsoft.ManagedIdentity/userAssignedIdentities",location:"westus3",tags:{project:"clientflow",expiresOn:$expiry}}]' <<< "$with_app" > "$AZ_TEST_RESOURCES"
jq -nc --arg expiry "$expires" '{state:"Failed",location:"westus3",expiresOn:$expiry,
  postgresServerName:"clientflow-pg-aabbccdd",storageAccountName:"clientflowdemoaabbccdd",
  environmentName:"clientflow-env",containerAppName:"clientflow-web",migrationJobName:"clientflow-migrate",
  githubIdentityName:"clientflow-github",githubRepository:"JuanMatos1/Clientflow_CRM-",
  databaseAdminLogin:"clientflowadmin",image:"ghcr.io/juanmatos1/clientflow-crm:latest",outboundIps:["20.1.2.3"]}' > "$AZ_TEST_FAILED"
jq '.properties.provisioningState="Succeeded"' <<< "$app" > "$AZ_TEST_APP"
echo '{"properties":{"provisioningState":"Succeeded","environmentMode":"WorkloadProfiles","workloadProfiles":[{"name":"Consumption","workloadProfileType":"Consumption"}]}}' > "$AZ_TEST_ENVIRONMENT"
echo '{"kind":"StorageV2","sku":{"name":"Standard_LRS"},"properties":{"allowBlobPublicAccess":false,"allowSharedKeyAccess":true,"supportsHttpsTrafficOnly":true,"minimumTlsVersion":"TLS1_2","networkAcls":{"defaultAction":"Deny","bypass":"AzureServices","ipRules":[{"action":"Allow","value":"20.1.2.3"}]}}}' > "$AZ_TEST_STORAGE"
echo '{"name":"clientflow-github","principalId":"test-principal"}' > "$AZ_TEST_IDENTITY"
echo '{"properties":{"issuer":"https://token.actions.githubusercontent.com","subject":"repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production","audiences":["api://AzureADTokenExchange"]}}' > "$AZ_TEST_FEDERATION"
echo '[{"principalId":"test-principal","scope":"/subscriptions/test-subscription/resourceGroups/rg-clientflow-demo","roleDefinitionId":"/subscriptions/test-subscription/providers/Microsoft.Authorization/roleDefinitions/b24988ac-6180-42a0-ab88-20f7382dd24c"}]' > "$AZ_TEST_ROLES"
echo '[]' > "$AZ_TEST_SERVERS"
echo '[]' > "$AZ_TEST_JOBS"

run_application_recovery() {
  : > "$AZ_TEST_LOG"
  status=0
  printf 'test-user\nfake-read-only-token\n' |
    PATH="$temporary/bin:$PATH" bash "$provisioner" --resume-application "$@" \
      > "$temporary/output" 2>&1 || status=$?
}

run_application_recovery
[[ "$status" == 42 ]]
jq -e --arg expires "$expires" '.location == "westus3" and .databaseLocation == "centralus" and .expiresOn == $expires and .postgresServerName == "clientflow-pg-aabbccdd-cus" and .storageAccountName == "clientflowdemoaabbccdd"' "$AZ_TEST_PARAMS" >/dev/null
if grep -q 'deployment group create --name clientflow-bootstrap' "$AZ_TEST_LOG"; then
  echo 'FAIL: application recovery redeployed the existing bootstrap' >&2
  exit 1
fi

for entry in \
  'failed.json|.state="Succeeded"' \
  'failed.json|.state="Running"' \
  'failed.json|.expiresOn="different"' \
  'failed.json|.storageAccountName="foreign"' \
  'failed.json|.postgresServerName="clientflow-pg-11223344"' \
  'failed.json|.postgresServerName="clientflow-pg-aabbccdd-cus"' \
  'resources.json|. + [{name:"foreign"}]' \
  'servers.json|["populated-server"]' \
  'jobs.json|["existing-job"]' \
  'app.json|.properties.configuration.ingress={external:true}' \
  'app.json|.properties.configuration.secrets=[{name:"database-url"}]' \
  'environment.json|.properties.environmentMode="Express"' \
  'storage.json|.properties.networkAcls.defaultAction="Allow"' \
  'storage.json|.properties.networkAcls.ipRules=[{action:"Allow",value:"40.1.2.3"}]' \
  'federation.json|.properties.subject="repo:foreign/repo:environment:production"' \
  'federation.json|.properties.subject="repo:JuanMatos1/Clientflow_CRM-:environment:production"' \
  'federation.json|.properties.subject="repo:JuanMatos1@1/Clientflow_CRM-@1488606452:environment:production"' \
  'federation.json|.properties.subject="repo:JuanMatos1@74882386/Clientflow_CRM-@1:environment:production"' \
  'roles.json|.[0].roleDefinitionId="/owner"'; do
  fixture="${entry%%|*}"
  mutation="${entry#*|}"
  cp "$temporary/$fixture" "$temporary/fixture-backup.json"
  jq "$mutation" "$temporary/fixture-backup.json" > "$temporary/$fixture"
  run_application_recovery
  if [[ "$status" != 1 ]] || grep -Eq 'provider register|deployment group create|group create' "$AZ_TEST_LOG"; then
    echo "FAIL: unsafe application recovery state accepted: $fixture" >&2
    exit 1
  fi
  cp "$temporary/fixture-backup.json" "$temporary/$fixture"
done

# The approved attempts are bounded: Central US cannot repeat itself, and
# Canada requires the failed Central US database operation's capacity error.
export AZ_TEST_ALLOCATION_FAILURES="$temporary/allocation-failures.json"
cp "$AZ_TEST_FAILED" "$temporary/original-failed.json"
for previous_region in northcentralus centralus canadacentral eastus; do
  jq --arg region "$previous_region" '.databaseLocation=$region' "$temporary/original-failed.json" > "$AZ_TEST_FAILED"
  run_application_recovery --database-region centralus
  if [[ "$previous_region" == northcentralus ]]; then
    [[ "$status" == 42 ]]
  else
    [[ "$status" == 1 ]]
    if grep -Eq 'provider register|deployment group create' "$AZ_TEST_LOG"; then exit 1; fi
  fi
done
jq '.databaseLocation="centralus" | .postgresServerName="clientflow-pg-aabbccdd-cus"' "$temporary/original-failed.json" > "$AZ_TEST_FAILED"
for capacity_code in RegionalAllocationFailed AllocationFailed ZonalAllocationFailed SkuNotAvailable; do
  jq -nc --arg code "$capacity_code" '[{state:"Failed",error:{code:$code}}]' > "$AZ_TEST_ALLOCATION_FAILURES"
  run_application_recovery --database-region canadacentral
  [[ "$status" == 42 ]]
  jq -e --arg expires "$expires" '.location == "westus3" and .databaseLocation == "canadacentral" and .expiresOn == $expires and .postgresServerName == "clientflow-pg-aabbccdd-cac" and .storageAccountName == "clientflowdemoaabbccdd"' "$AZ_TEST_PARAMS" >/dev/null
done
export AZ_TEST_NAME_AVAILABLE=false
run_application_recovery --database-region canadacentral
[[ "$status" == 1 ]]
grep -q 'checkNameAvailability' "$AZ_TEST_LOG"
if grep -q 'deployment group create' "$AZ_TEST_LOG"; then exit 1; fi
unset AZ_TEST_NAME_AVAILABLE
echo '[{"state":"Failed","error":{"code":"ResourceDeploymentFailure","details":[{"code":"RegionalAllocationFailed"}]}}]' > "$AZ_TEST_ALLOCATION_FAILURES"
run_application_recovery --database-region canadacentral
[[ "$status" == 42 ]]
for failure in \
  '[]' \
  '[{state:"Running",error:{code:"RegionalAllocationFailed"}}]' \
  '[{state:"Failed",error:{code:"AuthorizationFailed"}}]' \
  '[{state:"Failed",error:null}]' \
  '[{state:"Failed",error:{code:"DeploymentFailed",details:[]}}]' \
  '[{state:"Failed",error:{code:"DeploymentFailed",details:[{code:"RegionalAllocationFailed"},{code:"InvalidParameter"}]}}]'; do
  printf '%s' "$failure" > "$AZ_TEST_ALLOCATION_FAILURES"
  run_application_recovery --database-region canadacentral
  [[ "$status" == 1 ]]
  if grep -Eq 'provider register|deployment group create' "$AZ_TEST_LOG"; then exit 1; fi
done
echo '[{"state":"Failed","error":{"code":"RegionalAllocationFailed"}}]' > "$AZ_TEST_ALLOCATION_FAILURES"
jq '.databaseLocation="northcentralus"' "$temporary/original-failed.json" > "$AZ_TEST_FAILED"
run_application_recovery --database-region canadacentral
[[ "$status" == 1 ]]
cp "$temporary/original-failed.json" "$AZ_TEST_FAILED"
run_application_recovery --database-region belgiumcentral
[[ "$status" == 1 && ! -s "$AZ_TEST_LOG" ]]

for quota_limit in 0 8; do
  export AZ_TEST_QUOTA="$quota_limit"
  run_application_recovery
  if [[ "$quota_limit" == 0 ]]; then
    [[ "$status" == 1 ]]
    if grep -q 'deployment group create' "$AZ_TEST_LOG"; then exit 1; fi
  else
    [[ "$status" == 42 ]]
  fi
done
