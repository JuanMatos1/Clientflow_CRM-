#!/usr/bin/env bash
# Pure validation shared by provisioning and its failure-path tests.

valid_outbound_ips() {
  jq -e '
    type == "array" and length > 0 and
    all(.[]; type == "string" and . != "0.0.0.0" and
      (split(".") | length == 4 and
        all(.[]; test("^[0-9]{1,3}$") and (tonumber <= 255))))
  ' >/dev/null 2>&1 <<< "$1"
}

valid_bootstrap_group() {
  local group_json="$1" now="$2" expiry
  jq -e '
    .name == "rg-clientflow-demo" and .location == "westus3" and
    .tags.project == "clientflow" and
    .tags.purpose == "temporary-student-demo" and
    (.tags.expiresOn | type == "string")
  ' >/dev/null 2>&1 <<< "$group_json" || return 1
  expiry=$(date -u -d "$(jq -r '.tags.expiresOn' <<< "$group_json")" +%s) || return 1
  (( expiry > now && expiry <= now + 30 * 86400 ))
}

valid_bootstrap_resources() {
  local resources_json="$1" expires_on="$2"
  jq -e --arg expires "$expires_on" '
    type == "array" and (length == 2 or length == 3) and
    ([.[].name] | unique | length) == length and
    any(.[]; .name == "clientflow-logs" and
      (.type | ascii_downcase) == "microsoft.operationalinsights/workspaces") and
    any(.[]; .name == "clientflow-env" and
      (.type | ascii_downcase) == "microsoft.app/managedenvironments") and
    all(.[];
      .location == "westus3" and .tags.project == "clientflow" and
      .tags.expiresOn == $expires and
      ((.name == "clientflow-logs" and
        (.type | ascii_downcase) == "microsoft.operationalinsights/workspaces") or
       (.name == "clientflow-env" and
        (.type | ascii_downcase) == "microsoft.app/managedenvironments") or
       (.name == "clientflow-web" and
        (.type | ascii_downcase) == "microsoft.app/containerapps")))
  ' >/dev/null 2>&1 <<< "$resources_json"
}

valid_bootstrap_app() {
  jq -e '
    .properties.configuration.ingress == null and
    (.properties.configuration.secrets // [] | length) == 0 and
    (.properties.configuration.registries // [] | length) == 0 and
    .properties.template.scale.minReplicas == 0 and
    .properties.template.scale.maxReplicas == 1 and
    (.properties.template.containers | length) == 1 and
    .properties.template.containers[0].image ==
      "mcr.microsoft.com/azuredocs/containerapps-helloworld:latest" and
    (.properties.template.containers[0].env // [] | length) == 0
  ' >/dev/null 2>&1 <<< "$1"
}
