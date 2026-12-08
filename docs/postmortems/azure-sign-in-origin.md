# Azure sign-in rejected the browser's own origin

**Observed:** staged classroom rollout on 2026-12-08. **Spec:** `docs/specs/auth.md`.

## Report

Submitting the displayed test developer credentials on the staged Azure login
returned 403 with "Submit this request from the application." Password setup uses
the same guard and could not activate the intended private developer account.

## Expected vs actual

The authentication contract requires a matching Origin. The browser supplied its
own HTTPS origin, but the guard compared it with Next.js's internal reconstructed
request URL behind Azure's HTTPS ingress.

## Root cause

The guard assumed the framework request URL always represented the external
browser origin. Local HTTP tests shared that assumption and did not model a
reverse proxy. Separately, the release check searched for a literal button label
that React separates with an HTML comment, stopping promotion even when present.
The fixed login surface also covered the shared notice in the root layout.

## The fix

All existing guarded API writes use one origin check. In Azure it permits only
HTTPS on the exact app/current revision hosts derived from platform metadata,
with an Origin/request-host match; foreign hosts and forwarded-header spoofing
remain rejected. The login reserves space for the classroom notice.

## Why our defenses missed it

Tests constructed public request URLs directly; release verification checked
health and page text without submitting credentials through actual ingress.

## What changed beyond the fix

The auth spec describes proxy-aware matching. Regression tests cover public and
revision hosts, internal request URLs, spoofing, malformed metadata and local
behavior. The staged release check submits the public test credentials and verifies
that their session cannot access private developer administration before promotion.
