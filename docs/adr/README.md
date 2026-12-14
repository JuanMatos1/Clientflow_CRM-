# Architecture Decision Records

Every ADR captures one decision: context, chosen option, and known tradeoffs.
ADRs are immutable once accepted — to change a decision, write a new ADR
that supersedes the old one.

## Index

| # | Title | Status |
|---|---|---|
| 0001 | [Monorepo with pnpm workspaces + Turborepo](0001-monorepo-turbo.md) | Accepted |
| 0002 | [Subagent permission model — granular bash allowlist](0002-subagent-permission-model.md) | Accepted |
| 0003 | [Dev identity stub with env-flagged production guard](0003-dev-identity-stub.md) | Accepted |
| 0004 | [Prisma as ORM](0004-prisma-orm.md) | Accepted |
| 0005 | [PGlite for tests, three-door client](0005-pglite-tests.md) | Accepted |
| 0006 | [Bytes in blob storage, name in DB](0006-blob-storage.md) | Accepted |
| 0007 | [Postgres LISTEN/NOTIFY for live SSE](0007-pg-notify-sse.md) | Accepted |
| 0008 | [Azurite seam for local Azure dev](0008-azurite-seam.md) | Accepted |
| 0009 | [Validation + queries live in a web-only domain package](0009-domain-web-only.md) | Accepted |
| 0010 | [Reviewer-agent lifecycle and authority](0010-reviewer-agent-lifecycle.md) | Accepted |
| 0011 | [Ideation pipeline + @research subagent](0011-ideation-pipeline.md) | Accepted |
| 0012 | [Business is the tenant and data-access boundary](0012-business-tenant-boundary.md) | Proposed |
| 0013 | [Restore username-only demo sign-in](0013-restore-demo-sign-in.md) | Accepted |
| 0014 | [Developer provisioning and password-based owner activation](0014-developer-provisioned-owner-access.md) | Accepted |
| 0015 | [Browser role selection and ready-to-use project test accounts](0015-browser-role-login-for-project-testing.md) | Accepted |
| 0016 | [Reusable public business templates with a private owner inbox](0016-business-website-templates.md) | Accepted |
| 0017 | [Owner self-service signup and website ownership](0017-owner-self-service-signup.md) | Accepted |
| 0018 | [Local-only unverified owner signup for demos](0018-local-demo-owner-signup.md) | Accepted |
| 0019 | [Student demo expiry keeps Contributor permissions and reports owner role cleanup](0019-student-demo-expiry-role-cleanup.md) | Accepted |
| 0020 | [Student demo PostgreSQL in North Central US with guarded application recovery](0020-student-demo-cross-region-database.md) | Accepted |
| 0021 | [Bounded student demo database recovery in Central US and Canada Central](0021-student-demo-bounded-region-recovery.md) | Accepted |
| 0022 | [Distinct database names for approved regional recovery attempts](0022-student-demo-regional-database-names.md) | Accepted |
| 0023 | [Expiring hosted classroom CRM demo](0023-hosted-classroom-crm-demo.md) | Accepted |
| 0024 | [Private main developer and developer account management](0024-main-developer-account-management.md) | Accepted |
| 0025 | [Developer-only website creation](0025-developer-only-website-creation.md) | Accepted |
| 0026 | [Restore standard signup alongside tailored website requests](0026-restore-demo-signup-options.md) | Accepted |
