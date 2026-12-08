# GitHub's immutable OIDC subject did not match Azure federation

**Reported:** December 8, 2026 first production deployment · **Spec:** `docs/specs/deploy.md`

## Report

Main workflow 48150935837 passed checks and published its image, then Azure
login failed with `AADSTS700213`. Migrations and traffic promotion did not run.
The token subject was
`repo:JuanMatos1@74882386/Clientflow_CRM-@1488606452:environment:production`;
the Azure credential still expected the older name-only subject.

## Expected vs actual

The existing resource-group Contributor identity should authenticate only this
repository's production environment. Its issuer and audience were correct,
but an exact subject comparison rejected GitHub's immutable IDs.

## Root cause

The template assumed the legacy OIDC format. GitHub's repository API reports
`use_immutable_subject: true` and the ID-qualified prefix used by the token.
[GitHub's OIDC reference](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims)
documents this default for new repositories. The same mismatch also prevented
the scheduled expiry workflow from authenticating.

## The fix

Match the exact immutable production subject in the template, recovery
validation, and existing Azure credential. Keep the issuer, audience, identity,
Contributor scope, environment, and expiry unchanged. Do not weaken GitHub's
subject format or introduce wildcard trust.

## Why our defenses missed it

Recording CLI tests modeled only the legacy subject. Bicep compilation and
resource provisioning do not exchange a real GitHub OIDC token, so the first
production login was the first end-to-end authentication check.

## What changed beyond the fix

Tests now accept only the intended immutable owner/repository IDs and reject
legacy and foreign-ID subjects. The spec and runbook document verification
against GitHub's OIDC configuration and the narrow existing-credential repair.
The failed deployment job must authenticate successfully before migrations
and traffic promotion can complete; an enabled schedule alone is not proof
that expiry authentication works.
