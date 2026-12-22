# 002. Evaluate ADR drift deterministically

Date: 2026-12-04
Status: superseded by [005](005-rules-from-the-decision-page.md) on 2026-12-22. The check is still a
pure function. The page format, the rule names and the offline mode below no longer exist.

## Context

ContextGuard is judged on a claim reviewers can check: a Jira issue and its Bitbucket pull
request either respect the Confluence ADR contracts or they do not. A prompt-only "AI review"
cannot be re-run to the same answer, cannot be tested offline, and cannot justify blocking a
pull request. Two further constraints force the shape of the engine:

- The Forge runtime has no database, so the same inputs must always produce the same report
  (`PASS` / `WARN` / `BLOCK` plus findings) with no wall-clock or network reads inside the
  decision.
- One submission may declare one main category and one bonus category, and here the bonus is
  **Best Agents**: the Rovo agent and its reusable `action` modules must answer from a report,
  never from the model's own judgement.

The final report must also be usable by three consumers with one shape: the Custom UI panel, the
Rovo `action` handlers, and the read-only `rovo:mcp` tools.

## Decision

`packages/core` is the only place that decides drift, and it is pure:

1. `adrParser.ts` turns a Confluence ADF document or a Markdown ADR into a typed
   `AdrContract`. It rejects a page without `Status` or without a non-empty `PathScopes` list
   (and a `Superseded` ADR without `SupersededBy`) with `InvalidAdrContractError` (422).
2. `driftEvaluator.ts` is a deterministic rule engine over `IssueContext`, `PullRequestDiff`,
   `AdrContract[]` and `WaiverRecord[]`. Rule codes and severities are fixed constants:
   `DRIFT_FORBIDDEN_DEP` (`BLOCK`), `DRIFT_UNCOVERED_BOUNDARY` (`WARN`),
   `DRIFT_SUPERSEDED_ADR_REF` (`WARN`), `DRIFT_MISSING_ADR_LINK` (`WARN`). Findings are sorted
   by `(code, adrId, filePath, line)`, so two identical inputs give byte-identical JSON.
3. The evaluation instant arrives as `evaluatedAtIso`; the entrypoint injects the clock. Core
   never reads `Date.now()`, `process.env`, or the network, and never imports `@forge/*`.
4. Empty or unmatched changed paths produce `PASS` with zero findings. A waiver
   (`issueKey` + `adrId` + `ruleCode`) marks a finding `waived` and keeps it visible, so a
   waived `BLOCK` downgrades the report to `WARN` instead of hiding the evidence.
5. `line` is the 1-based index of the added line inside `addedLines` for that file. The diff
   source shape (`{ path, addedLines, removedLines }`) carries no file line map, and pretending
   otherwise with a computed value we cannot verify would be dishonest.
6. `apps/forge` implements the ports twice: `fixtureAdapters.ts` (deterministic offline data,
   used by the simulator and every test) and `atlassianAdapters.ts` (Jira, Confluence,
   Bitbucket and Forge storage). `index.ts` is the only module that chooses between them.
7. The Rovo agent's own prompt may not invent findings: `formatRovoActionResponse` renders the
   report verbatim, and `draftAdrWaiverComment` returns the drafted comment plus the
   re-evaluated report.
8. Malformed action or resolver _payloads_ raise `InvalidAdrContractError` (422); evaluation
   failures (unlinked pull request, unknown issue, waiver reason too short) raise
   `DriftEvaluationError` (400). This keeps the gate's required 422 validation responses while
   `DriftEvaluationError` stays the 400 evaluation failure class.
9. `apps/ui` receives the report through a typed `ForgeBridgePort` with a `@forge/bridge`
   adapter and an offline `createMockBridge()` built on the same core engine, so the Custom UI
   renders and is tested with no Atlassian tenant.

## Consequences

- Reviewers can re-run `pnpm test` and get the same verdicts, and a failing gate points at an
  exact rule, ADR page version, file and added-line index.
- Stored waivers are the only mutable state; the engine itself cannot drift between runs.
- The engine only understands the rules above. A team whose ADR conventions differ needs a new
  rule and a new ADR, not a softer prompt.
- Real-tenant adapters are compiled but cannot be verified here. That takes `forge deploy` and
  `forge install` on a site.
