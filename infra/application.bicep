targetScope = 'resourceGroup'

@description('Azure region for the project resources.')
param location string = resourceGroup().location

@description('Approved B1ms database region; the other resources remain in the app region.')
@allowed([
  'centralus'
  'canadacentral'
])
param databaseLocation string = 'centralus'

param environmentName string
param environmentOutboundIpAddresses array
param containerAppName string
param migrationJobName string
param postgresServerName string
param storageAccountName string
param githubIdentityName string
param image string
param ghcrUsername string
@secure()
param ghcrPullToken string
param databaseAdminLogin string = 'clientflowadmin'
@secure()
param databaseAdminPassword string
param expiresOn string
param githubRepository string = 'JuanMatos1/Clientflow_CRM-'
param githubOwnerId string = '74882386'
param githubRepositoryId string = '1488606452'

resource acaEnvironment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: environmentName
}

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2022-12-01' = {
  name: postgresServerName
  location: databaseLocation
  tags: {
    project: 'clientflow'
    expiresOn: expiresOn
  }
  sku: {
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '16'
    administratorLogin: databaseAdminLogin
    administratorLoginPassword: databaseAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
    highAvailability: {
      mode: 'Disabled'
    }
  }
}

resource postgresDatabase 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2022-12-01' = {
  parent: postgres
  name: 'clientflow'
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

resource postgresFirewallRules 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2022-12-01' = [for (address, index) in environmentOutboundIpAddresses: {
  parent: postgres
  name: 'aca-egress-${index}'
  properties: {
    startIpAddress: address
    endIpAddress: address
  }
}]

resource storage 'Microsoft.Storage/storageAccounts@2023-01-01' = {
  name: storageAccountName
  location: location
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  tags: {
    project: 'clientflow'
    expiresOn: expiresOn
  }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    networkAcls: {
      bypass: 'AzureServices'
      defaultAction: 'Deny'
      ipRules: [for address in environmentOutboundIpAddresses: {
        action: 'Allow'
        value: address
      }]
      virtualNetworkRules: []
    }
  }
}

resource githubIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: githubIdentityName
  location: location
  tags: {
    project: 'clientflow'
    expiresOn: expiresOn
  }
}

resource githubFederation 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: githubIdentity
  name: 'github-production'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${split(githubRepository, '/')[0]}@${githubOwnerId}/${split(githubRepository, '/')[1]}@${githubRepositoryId}:environment:production'
    audiences: [
      'api://AzureADTokenExchange'
    ]
  }
}

resource githubContributorRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(resourceGroup().id, githubIdentity.id, 'Contributor')
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'b24988ac-6180-42a0-ab88-20f7382dd24c')
    principalId: githubIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

var databaseUrl = 'postgresql://${databaseAdminLogin}:${databaseAdminPassword}@${postgres.properties.fullyQualifiedDomainName}:5432/clientflow?sslmode=require'
var storageConnectionString = 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${az.environment().suffixes.storage}'

resource web 'Microsoft.App/containerApps@2024-03-01' = {
  name: containerAppName
  location: location
  tags: {
    project: 'clientflow'
    expiresOn: expiresOn
  }
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Multiple'
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
        traffic: [
          {
            latestRevision: true
            weight: 100
          }
        ]
      }
      registries: [
        {
          server: 'ghcr.io'
          username: ghcrUsername
          passwordSecretRef: 'ghcr-pull-token'
        }
      ]
      secrets: [
        {
          name: 'database-url'
          value: databaseUrl
        }
        {
          name: 'storage-connection-string'
          value: storageConnectionString
        }
        {
          name: 'ghcr-pull-token'
          value: ghcrPullToken
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'web'
          image: image
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            {
              name: 'CLIENTFLOW_CLASSROOM_DEMO'
              value: '1'
            }
            {
              name: 'CLIENTFLOW_DEMO_EXPIRES_AT'
              value: expiresOn
            }
            {
              name: 'DATABASE_URL'
              secretRef: 'database-url'
            }
            {
              name: 'AZURE_STORAGE_CONNECTION_STRING'
              secretRef: 'storage-connection-string'
            }
            {
              name: 'PG_POOL_MAX'
              value: '1'
            }
            {
              name: 'NODE_ENV'
              value: 'production'
            }
            {
              name: 'PUBLIC_DEMO_BUSINESS_ID'
              value: 'clientflow-public-demo'
            }
          ]
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/api/health'
                port: 3000
                scheme: 'HTTP'
              }
              initialDelaySeconds: 5
              periodSeconds: 10
              timeoutSeconds: 5
              failureThreshold: 3
            }
            {
              type: 'Liveness'
              httpGet: {
                path: '/api/health'
                port: 3000
                scheme: 'HTTP'
              }
              initialDelaySeconds: 10
              periodSeconds: 30
              timeoutSeconds: 5
              failureThreshold: 3
            }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

resource migrationJob 'Microsoft.App/jobs@2024-03-01' = {
  name: migrationJobName
  location: location
  tags: {
    project: 'clientflow'
    expiresOn: expiresOn
  }
  properties: {
    environmentId: acaEnvironment.id
    configuration: {
      triggerType: 'Manual'
      replicaTimeout: 1800
      replicaRetryLimit: 0
      manualTriggerConfig: {
        parallelism: 1
        replicaCompletionCount: 1
      }
      secrets: [
        {
          name: 'database-url'
          value: databaseUrl
        }
        {
          name: 'ghcr-pull-token'
          value: ghcrPullToken
        }
      ]
      registries: [
        {
          server: 'ghcr.io'
          username: ghcrUsername
          passwordSecretRef: 'ghcr-pull-token'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'migrate'
          image: image
          command: [
            '/bin/sh'
            '-c'
          ]
          args: [
            'pnpm --filter @project/migrate dev && pnpm --filter @project/migrate seed:public-demo'
          ]
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            {
              name: 'DATABASE_URL'
              secretRef: 'database-url'
            }
            {
              name: 'PG_POOL_MAX'
              value: '1'
            }
            {
              name: 'NODE_ENV'
              value: 'production'
            }
          ]
        }
      ]
    }
  }
}

output containerAppUrl string = 'https://${web.properties.configuration.ingress.fqdn}'
output postgresFqdn string = postgres.properties.fullyQualifiedDomainName
output githubClientId string = githubIdentity.properties.clientId
output githubTenantId string = tenant().tenantId
output githubPrincipalId string = githubIdentity.properties.principalId
output githubRoleAssignmentName string = githubContributorRole.name
output migrationJobName string = migrationJob.name
output storageAccountName string = storage.name
output expiresOn string = expiresOn
