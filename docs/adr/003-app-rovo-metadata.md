# 003. app.rovo discovery metadata for the rovo:mcp module

Date: 2026-12-09
Status: accepted, updated 2026-12-22

## Context

ContextGuard declares a `rovo:mcp` module (`contextguard-mcp`, two read-only
tools) alongside its `rovo:agent`. The Forge manifest reference ("Rovo
metadata", updated 2026-12-04) states that `app.rovo` is **Conditional** —
required when the manifest defines a `rovo:skill` or `rovo:mcp` module — with
`tag` (required, at most 8 characters), `description` (required, at most 100
characters) and `keywords` (required string list, combined length at most 50
characters). Deployments without it are blocked from 2027-01-05, the first day
of Codegeist 2026 judging.

The validator this repo pins, `@forge/manifest` 13.9.1, predates the field: its
`AppSchema` has `additionalProperties: false` and no `rovo` property, so
`validate(false, manifest.yml)` rejects the documented metadata with the single
error `app should NOT have additional property 'rovo'`. The latest published
`@forge/manifest` on npm (13.10.0, schema read 2026-12-09) has the same gap.

## Decision

Add the metadata to `apps/forge/manifest.yml`:

```yaml
rovo:
  tag: ctxguard
  description: Audit pull requests against Confluence ADR contracts and report drift.
  keywords:
    - adr-drift
    - architecture
    - pull-request
```

`tag` is 8 characters, `description` is within 100 characters, and the keywords
combine to 33 characters (9 + 12 + 12). The copy names only what the two
read-only MCP tools do (ADR 002). `manifest.test.ts` asserts the limits
directly and tolerates exactly the one known validator-lag error above: every
other validation problem still fails the test, and the tolerance is designed
to become a dead branch (zero lag errors, `success: true`) once the validator
is upgraded.

## Consequences

- A human running `forge lint` / `forge deploy` must use a Forge CLI whose
  bundled manifest schema accepts `app.rovo`. If the
  installed CLI still rejects it, update `@forge/cli` to the latest release
  first; do not remove the metadata to satisfy an older validator.
- When `@forge/manifest` ships the `rovo` property, upgrade the pinned
  devDependency in the lockfile and delete the tolerance branch in
  `manifest.test.ts`; the limits test stays.
- Nothing else in the manifest changes: one `rovo:mcp` server, two tools,
  unchanged scopes.

## Update, 2026-12-22

- The MCP server has three tools now, and the wording of the metadata changed
  with them. The manifest is the current text.
- `@forge/manifest` 13.11.0, which comes with Forge CLI 16.2.0, still reports the
  same single error. No newer CLI was available that day.
- That error makes the validator skip its later checks, which hid four duplicate
  module keys. `manifest.test.ts` now runs those checks on their own as well, the
  way `forge lint` does. `forge lint` and `forge deploy` leave the schema to
  Atlassian's servers, and what those say about `app.rovo` is not known yet.
- If `forge lint` or `forge deploy` refuses the block, remove it for that deploy,
  because Atlassian does not require it before 2027-01-05. Put it back, and
  deploy again, as soon as the CLI accepts it. This replaces "do not remove the
  metadata" above.
