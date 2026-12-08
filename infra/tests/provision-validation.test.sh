#!/usr/bin/env bash
# Exercise firewall and resume rejection paths without Azure or credentials.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/../lib/provision-validation.sh"

reject() {
  if "$@"; then
    echo "FAIL: unexpectedly accepted $1" >&2
    exit 1
  fi
}

valid_outbound_ips '["20.1.2.3", "40.5.6.7"]'
for invalid in '' null '[]' '{}' 'not-json' '[null]' '[42]' \
  '["20.1.2.999"]' '["20.1.2"]' '["0.0.0.0"]' \
  '["20.1.2.3/24"]' '["20.1.2.x"]'; do
  reject valid_outbound_ips "$invalid"
done

now=$(date -u +%s)
expires=$(date -u -d '+1 day' +'%Y-%m-%dT%H:%M:%SZ')
group=$(jq -nc --arg expiry "$expires" '{name:"rg-clientflow-demo",location:"westus3",
  tags:{project:"clientflow",purpose:"temporary-student-demo",expiresOn:$expiry}}')
valid_bootstrap_group "$group" "$now"
reject valid_bootstrap_group "$group" "$((now + 2 * 86400))"
for mutation in '.name="other"' '.location="eastus"' '.tags.project="other"' \
  '.tags.purpose="other"' '.tags.expiresOn="invalid"' '.tags.expiresOn=null'; do
  reject valid_bootstrap_group "$(jq "$mutation" <<< "$group")" "$now"
done
far_expiry=$(date -u -d '+40 days' +'%Y-%m-%dT%H:%M:%SZ')
reject valid_bootstrap_group "$(jq --arg expiry "$far_expiry" '.tags.expiresOn=$expiry' <<< "$group")" "$now"

resources=$(jq -nc --arg expiry "$expires" '[
  {name:"clientflow-logs",type:"Microsoft.OperationalInsights/workspaces"},
  {name:"clientflow-env",type:"Microsoft.App/managedEnvironments"}]
  | map(. + {location:"westus3",tags:{project:"clientflow",expiresOn:$expiry}})')
valid_bootstrap_resources "$resources" "$expires"
for mutation in '.[0].name="foreign"' '.[1].type="Microsoft.Storage/storageAccounts"' \
  '.[0].tags.project="foreign"' '.[1].location="eastus"' \
  '.[0].tags.expiresOn="expired"' '.[0:1]' '. + [.[0]]' \
  '. + [{name:"unexpected",type:"Microsoft.DBforPostgreSQL/flexibleServers"}]'; do
  reject valid_bootstrap_resources "$(jq "$mutation" <<< "$resources")" "$expires"
done
with_app=$(jq '. + [.[1] | .name="clientflow-web" | .type="Microsoft.App/containerApps"]' <<< "$resources")
valid_bootstrap_resources "$with_app" "$expires"

app='{"properties":{"configuration":{},"template":{"containers":[{"name":"web",
  "image":"mcr.microsoft.com/azuredocs/containerapps-helloworld:latest"}],
  "scale":{"minReplicas":0,"maxReplicas":1}}}}'
valid_bootstrap_app "$app"
for mutation in '.properties.configuration.ingress={external:true}' \
  '.properties.configuration.secrets=[{name:"database-url"}]' \
  '.properties.configuration.registries=[{server:"ghcr.io"}]' \
  '.properties.template.scale.minReplicas=1' \
  '.properties.template.scale.maxReplicas=2' \
  '.properties.template.containers[0].image="ghcr.io/juanmatos1/clientflow-crm:latest"' \
  '.properties.template.containers[0].env=[{name:"DATABASE_URL"}]'; do
  reject valid_bootstrap_app "$(jq "$mutation" <<< "$app")"
done

# Run the real provisioner against a recording Azure CLI. Invalid discovery
# must never reach the application deployment; valid app IPs must reach its
# firewall parameter unchanged. No Azure service or real credential is used.
temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT
mkdir "$temporary/bin"
export AZ_TEST_LOG="$temporary/azure.log" AZ_TEST_IPS="$temporary/ips.json"
cat > "$temporary/bin/az" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$AZ_TEST_LOG"
case "$*" in
  'account set '*) ;;
  'account show '*) echo test-subscription ;;
  'group exists '*) echo false ;;
  'provider register '*) ;;
  'provider show '*) echo Registered ;;
  'postgres flexible-server list-skus '*) echo true ;;
  'group create '*) ;;
  'deployment group create --name clientflow-bootstrap '*) ;;
  'containerapp show '*) printf '%s' "$AZ_TEST_RESPONSE" ;;
  'deployment group create --name clientflow-application '*)
    while (( $# )); do
      if [[ "$1" == '--parameters' ]]; then
        jq '.parameters.environmentOutboundIpAddresses.value' "${2#@}" > "$AZ_TEST_IPS"
        exit 42
      fi
      shift
    done
    exit 99 ;;
  *) echo "Unexpected mock Azure invocation: $*" >&2; exit 99 ;;
esac
MOCK
cat > "$temporary/bin/curl" <<'MOCK'
#!/usr/bin/env bash
echo '{"token":"fake-registry-token"}'
MOCK
cat > "$temporary/bin/sleep" <<'MOCK'
#!/usr/bin/env bash
exit 0
MOCK
chmod +x "$temporary/bin/az" "$temporary/bin/curl" "$temporary/bin/sleep"
provisioner="$(dirname "${BASH_SOURCE[0]}")/../provision.sh"
for response in '' null '[]' 'malformed' '["0.0.0.0"]' '["20.1.2.999"]' '["20.1.2.3"]'; do
  : > "$AZ_TEST_LOG"
  status=0
  printf 'test-user\nfake-read-only-token\n' |
    PATH="$temporary/bin:$PATH" AZ_TEST_RESPONSE="$response" bash "$provisioner" \
      > "$temporary/output" 2>&1 || status=$?
  if [[ "$response" == '["20.1.2.3"]' ]]; then
    [[ "$status" == 42 ]]
    jq -e '. == ["20.1.2.3"]' "$AZ_TEST_IPS" >/dev/null
  else
    [[ "$status" == 1 ]]
    grep -q 'stopping before database and storage creation' "$temporary/output"
    if grep -q 'clientflow-application' "$AZ_TEST_LOG"; then
      echo 'FAIL: invalid discovery reached application deployment' >&2
      exit 1
    fi
  fi
  # The environment query is the original regression: it must not be used.
  if grep -q 'containerapp env show' "$AZ_TEST_LOG"; then
    echo 'FAIL: egress discovery queried the environment instead of the app' >&2
    exit 1
  fi
done
echo 'Provisioning validation tests passed.'
