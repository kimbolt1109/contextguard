import { describe, expect, it } from "vitest";

import { RULE_SEVERITY } from "./driftEvaluator";
import { matchesPathScope, matchesWildcard } from "./glob";

describe("matchesPathScope", () => {
  it("matches folder globs, single-star segments and file paths", () => {
    expect(
      matchesPathScope(
        "apps/forge/src/infrastructure/atlassianAdapters.ts",
        "apps/forge/src/infrastructure/**",
      ),
    ).toBe(true);
    expect(matchesPathScope("apps/ui/src/App.tsx", "apps/*/src/**")).toBe(true);
    expect(matchesPathScope("packages/core/src/domain/items.ts", "**/domain/*.ts")).toBe(true);
    expect(matchesPathScope("apps/ui/src/App.tsx", "apps/forge/**")).toBe(false);
    expect(
      matchesPathScope(
        "apps/forge/src/domain/guardianService.ts",
        "apps/forge/src/infrastructure/*.ts",
      ),
    ).toBe(false);
  });

  it("matches literal paths and normalizes Windows separators", () => {
    expect(matchesPathScope("apps\\ui\\src\\App.tsx", "apps/ui/src/App.tsx")).toBe(true);
    expect(matchesPathScope("./apps/ui/src/App.tsx", "apps/ui/src/App.tsx")).toBe(true);
  });

  it("covers a whole folder when the page names it without a wildcard", () => {
    expect(matchesPathScope("services/payments/api/charge.ts", "services/payments")).toBe(true);
    expect(matchesPathScope("services/payments/api/charge.ts", "services/payments/")).toBe(true);
    expect(matchesPathScope("services/payments-v2/charge.ts", "services/payments")).toBe(false);
  });

  it("reads **.ts as any TypeScript file below a folder", () => {
    expect(matchesPathScope("src/a/b/c.ts", "src/**.ts")).toBe(true);
    expect(matchesPathScope("src/a/b/c.py", "src/**.ts")).toBe(false);
  });

  it("takes brackets and dots literally", () => {
    expect(matchesPathScope("app/[id]/page.tsx", "app/[id]/**")).toBe(true);
    expect(matchesPathScope("app/i/page.tsx", "app/[id]/**")).toBe(false);
    expect(matchesPathScope("srcXa.ts", "src.a.ts")).toBe(false);
  });
});

describe("matchesWildcard", () => {
  it("matches runs and single characters", () => {
    expect(matchesWildcard("@legacy/ui-kit", "@legacy/*")).toBe(true);
    expect(matchesWildcard("log4j", "log?j")).toBe(true);
    expect(matchesWildcard("axios", "axio")).toBe(false);
    expect(matchesWildcard("", "*")).toBe(true);
  });

  it("answers at once for a pattern built to run away", () => {
    const started = performance.now();

    expect(matchesWildcard("a".repeat(5_000), `${"a*".repeat(40)}b`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe("RULE_SEVERITY", () => {
  it("blocks on forbidden imports and code, and warns on everything else", () => {
    expect(RULE_SEVERITY).toEqual({
      FORBIDDEN_IMPORT: "BLOCK",
      FORBIDDEN_CODE: "BLOCK",
      APPROVED_IMPORT_DROPPED: "WARN",
      SUPERSEDED_ADR: "WARN",
    });
  });
});
