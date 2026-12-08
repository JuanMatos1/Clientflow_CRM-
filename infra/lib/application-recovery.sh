#!/usr/bin/env bash
# Read-only evidence checks for a failed application allocation with no database.

valid_application_parameters() {
  jq -e --arg expires "$2" '
    (.storageAccountName | ltrimstr("clientflowdemo")) as $suffix |
    .state == "Failed" and .expiresOn == $expires and .location == "westus3" and
    (.databaseLocation == null or .databaseLocation == "westus3" or .databaseLocation == "northcentralus" or .databaseLocation == "centralus") and
    .environmentName == "clientflow-env" and .containerAppName == "clientflow-web" and
    .migrationJobName == "clientflow-migrate" and .githubIdentityName == "clientflow-github" and
    .githubRepository == "JuanMatos1/Clientflow_CRM-" and .databaseAdminLogin == "clientflowadmin" and
    (.storageAccountName | test("^clientflowdemo[a-f0-9]{8}$")) and
    ((.postgresServerName == ("clientflow-pg-" + $suffix) and
      (.databaseLocation == null or .databaseLocation == "westus3" or .databaseLocation == "northcentralus")) or
     (.databaseLocation == "centralus" and .postgresServerName == ("clientflow-pg-" + $suffix + "-cus"))) and
    (.image | test("^ghcr\\.io/juanmatos1/clientflow-crm:[A-Za-z0-9_.-]+$"))
  ' >/dev/null 2>&1 <<< "$1" &&
    valid_outbound_ips "$(jq -c '.outboundIps' <<< "$1")"
}

valid_database_region_recovery() {
  jq -ne --argjson previous "$1" --arg region "$2" --argjson failures "$3" '
    def capacity_error:
      (.code | IN("RegionalAllocationFailed", "AllocationFailed", "ZonalAllocationFailed", "SkuNotAvailable")) or
      ((.code | IN("DeploymentFailed", "ResourceDeploymentFailure")) and
       (.details | type == "array" and length > 0) and all(.details[]; capacity_error));
    if $region == "centralus" then
      ($previous.databaseLocation == null or $previous.databaseLocation == "westus3" or
       $previous.databaseLocation == "northcentralus")
    elif $region == "canadacentral" then
      $previous.databaseLocation == "centralus" and
      ($failures | type == "array" and length == 1) and
      $failures[0].state == "Failed" and ($failures[0].error | capacity_error)
    else false end
  ' >/dev/null 2>&1
}

valid_application_resources() {
  local bootstrap_resources
  jq -e --arg expires "$2" --arg storage "$3" '
    type == "array" and length == 5 and
    all(.[]; .location == "westus3" and .tags.project == "clientflow" and .tags.expiresOn == $expires) and
    ([.[] | select(.name == $storage and (.type | ascii_downcase) == "microsoft.storage/storageaccounts")] | length) == 1 and
    ([.[] | select(.name == "clientflow-github" and (.type | ascii_downcase) == "microsoft.managedidentity/userassignedidentities")] | length) == 1
  ' >/dev/null 2>&1 <<< "$1" || return 1
  bootstrap_resources=$(jq -c --arg storage "$3" 'map(select(.name != $storage and .name != "clientflow-github"))' <<< "$1")
  valid_bootstrap_resources "$bootstrap_resources" "$2" &&
    jq -e 'any(.[]; .name == "clientflow-web")' >/dev/null <<< "$bootstrap_resources"
}

valid_standard_environment() {
  jq -e '
    .properties.provisioningState == "Succeeded" and
    .properties.environmentMode == "WorkloadProfiles" and
    (.properties.workloadProfiles | length) == 1 and
    .properties.workloadProfiles[0].name == "Consumption" and
    .properties.workloadProfiles[0].workloadProfileType == "Consumption"
  ' >/dev/null 2>&1 <<< "$1"
}

valid_recovery_storage() {
  jq -e --argjson ips "$2" '
    .kind == "StorageV2" and .sku.name == "Standard_LRS" and
    .properties.allowBlobPublicAccess == false and .properties.allowSharedKeyAccess == true and
    .properties.supportsHttpsTrafficOnly == true and .properties.minimumTlsVersion == "TLS1_2" and
    .properties.networkAcls.defaultAction == "Deny" and
    .properties.networkAcls.bypass == "AzureServices" and
    (.properties.networkAcls.virtualNetworkRules // [] | length) == 0 and
    all(.properties.networkAcls.ipRules[]; .action == "Allow") and
    ([.properties.networkAcls.ipRules[].value | sub("/32$"; "")] | sort | unique) == ($ips | sort | unique)
  ' >/dev/null 2>&1 <<< "$1"
}

valid_recovery_identity() {
  jq -ne --argjson identity "$1" --argjson federation "$2" --argjson roles "$3" --arg scope "$4" '
    $identity.name == "clientflow-github" and
    ($identity.principalId | type == "string" and length > 0) and
    $federation.properties.issuer == "https://token.actions.githubusercontent.com" and
    $federation.properties.subject == "repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production" and
    $federation.properties.audiences == ["api://AzureADTokenExchange"] and
    ([$roles[] | select(.principalId == $identity.principalId)] | length) == 1 and
    all($roles[] | select(.principalId == $identity.principalId);
      (.scope | ascii_downcase) == ($scope | ascii_downcase) and
      (.roleDefinitionId | ascii_downcase | endswith("/b24988ac-6180-42a0-ab88-20f7382dd24c")))
  ' >/dev/null 2>&1
}
