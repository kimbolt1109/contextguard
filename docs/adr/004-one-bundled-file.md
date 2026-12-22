# 004. Upload one bundled file to Forge

Date: 2026-12-22
Status: accepted

## Context

The source uses the `@/` path alias and the workspace package `@contextguard/core`. Forge's own
bundler does not resolve the alias, so an app that passed every test could still fail to deploy.
Forge offers `app.package` with `bundler: manual@2026`, which uploads a folder as it is.

## Decision

Vite bundles `apps/forge/src/index.ts` and everything it needs into `apps/forge/dist/index.cjs`,
and the manifest points Forge at that folder. Each handler in the manifest is `index.<export>`.

## Consequences

- `pnpm run build` has to run before `forge deploy`.
- Forge does not check a folder that is uploaded as it is, so a missing dependency would only show
  at run time. `tests/integration/forgeHandlers.test.ts` loads the built file, looks for every
  handler the manifest names, and fails when the file needs a module that Node does not have.
- `tsc-alias` and `tsconfig.build.json` in `apps/forge` are no longer used.
- The bundle is not minified, so a stack trace in `forge logs` can be read.
