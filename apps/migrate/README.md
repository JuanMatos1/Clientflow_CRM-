# @project/migrate — the migration CLI and seed script

One-shot tools for managing the database schema and seed data. CI uses these
against a Postgres service container; local dev rarely needs them because the
db-server auto-applies migrations on boot.

## What it does

| Script | Command | Purpose |
|---|---|---|
| `src/index.ts` | `pnpm db:migrate` | Apply pending migrations over the wire |
| `src/seed.ts` | `pnpm db:seed` | Seed the demo user and starter items |
| `src/seed-public-demo.ts` | `pnpm --filter @project/migrate seed:public-demo` | Upsert the fictional, public-only website used by the Azure demo |

## Dependencies

- `@project/db` — `applyMigrations` for running SQL migration files
- `pg` — the PostgreSQL client driver

## Consumers

Developers and CI. No code imports from `@project/migrate`.

## Local dev

```bash
pnpm db:migrate      # apply pending migrations
pnpm db:seed         # seed demo data (safe to re-run — upserts)
```

Requires the database server running (start it with `pnpm dev` or `pnpm db:dev`).

The public demo seed creates no user, owner, or CRM records. Its contact form is
disabled when `PUBLIC_DEMO_BUSINESS_ID` is set to the demo business ID.

## The seed data

The seed creates a single user (`demo-user`) with three starter items. It's safe
to re-run — users upsert by ID, and items are only created if the user has none.
Edit `src/seed.ts` to change the starting data.