---
type: feature
---
# Owners open their live business website from the dashboard

## Why

Owners need an unmistakable way to visit the customer-facing website instead
of confusing the editor preview with the live booking and contact experience.

## Where it lives

- `apps/web/app/owner/page.tsx`: selected business dashboard.
- `apps/web/app/owner/owner-dashboard.css`: responsive dashboard presentation.
- `tests/integration/owner-dashboard.test.ts`: rendered dashboard verification.
- `docs/specs/businesses/owner-dashboard.md`: existing dashboard contract.

## Behavior

Every owner dashboard with an assigned business displays a prominent **Live
website** section below the business selector and above the workspace tools.
It identifies the selected business and explains: "This is the live website
your customers see. Open it to use booking, shopping, and contact features
available for your business."

When the business has a configured website template, **Open live website**
opens `/sites/<encoded-selected-business-id>` in a new tab, with an accessible
new-tab notice. The public destination continues to enforce its existing
feature availability. The section appears for every template and plan.

An unconfigured business shows "Your live website is not configured yet.
Contact your developer to complete the setup." and no dead link. An account
without an assigned business retains its existing empty dashboard. Switching
businesses updates the link and business name. Existing editing and preview
tools remain separate; their copy clearly identifies preview mode.

Existing authentication and membership checks remain authoritative: signed-out
owners go to login, developers go to their dashboard, and foreign or unknown
business selection returns 404. This presentation change makes no data writes.

## Examples

| State / input | Behavior |
| --- | --- |
| Salon owner opens dashboard | Live website section opens the salon's published site |
| Bakery or Contact owner opens dashboard | Same section opens that business's live site |
| Owner switches to another assigned business | Link targets the selected business only |
| Business has no configured template | Setup guidance appears without an active link |
| Owner selects a foreign business | 404; no foreign website link is rendered |

## Verify

Run `pnpm test`, `pnpm typecheck`, and `pnpm build`. Verify rendered links for
all templates, selected-business scoping, plan independence, and missing setup.
Use an authenticated local owner session to confirm dashboard HTML links to
the live site's working public route. When browser tooling is available,
activate the link with the keyboard and confirm it opens the published page
in a new tab rather than the editor preview; report unavailable UI checks.

## Constraints & decisions

Reuse the existing public route and scoped dashboard projection. Add no
dependencies, migrations, website creation permissions, or automatic changes
to public website configuration. Implement locally for review.

## Out of scope

Changing preview interaction, public booking rules, editing permissions,
subscriptions, or Azure deployment. Those remain in their existing contracts.
