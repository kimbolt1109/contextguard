import { describe, expect, it } from "vitest";

import type { AdrContract } from "./adrParser";
import { parseUnifiedDiff } from "./diff";
import { evaluateDrift } from "./driftEvaluator";
import type { Change, DriftEvaluationRequest, DriftReport, Waiver } from "./driftReport";

const HTTP_ADR: AdrContract = {
  id: "ADR-012",
  title: "One HTTP client",
  status: "Accepted",
  pathScopes: ["services/**"],
  forbiddenImports: ["axios", "got"],
  forbiddenCode: [],
  approvedImports: ["@acme/http"],
  owner: "Platform team",
  pageId: "1012",
  version: 4,
};
const MONEY_ADR: AdrContract = {
  ...HTTP_ADR,
  id: "ADR-020",
  title: "Money is stored in cents",
  pathScopes: ["services/billing"],
  forbiddenImports: [],
  forbiddenCode: ["toFixed("],
  approvedImports: [],
  pageId: "1020",
};
const OLD_DATE_ADR: AdrContract = {
  ...HTTP_ADR,
  id: "ADR-003",
  title: "Moment for dates",
  status: "Superseded",
  supersededBy: "ADR-7",
  pathScopes: [],
  forbiddenImports: [],
  approvedImports: [],
  pageId: "1003",
};
const DATE_ADR: AdrContract = {
  ...HTTP_ADR,
  id: "ADR-007",
  title: "date-fns for dates",
  pathScopes: ["web/**"],
  forbiddenImports: ["moment"],
  approvedImports: ["date-fns"],
  pageId: "1007",
};
const ADRS = [HTTP_ADR, MONEY_ADR, OLD_DATE_ADR, DATE_ADR];

function change(path: string, body: string[], overrides: Partial<Change> = {}): Change {
  const countWithout = (marker: string): number =>
    body.filter((line) => !line.startsWith(marker)).length;
  const diff = [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -10,${String(countWithout("+"))} +10,${String(countWithout("-"))} @@`,
    ...body,
  ].join("\n");
  return { id: "pr-1", title: "acme/shop #1", files: parseUnifiedDiff(diff), ...overrides };
}

function evaluate(changes: Change[], overrides: Partial<DriftEvaluationRequest> = {}): DriftReport {
  return evaluateDrift({
    issue: { key: "SHOP-1", mentionedAdrIds: ["ADR-012"] },
    changes,
    adrs: ADRS,
    ...overrides,
  });
}

function waive(findingKey: string): Waiver {
  return {
    findingKey,
    reason: "Agreed until the client supports streaming",
    createdAtIso: "2026-12-22T09:00:00.000Z",
  };
}

const AXIOS_CHANGE = change("services/checkout/client.ts", [
  " const retries = 3;",
  '-import { http } from "@acme/http";',
  '+import axios from "axios";',
  "+const client = axios.create();",
]);

describe("evaluateDrift", () => {
  it("blocks a forbidden import with the file, the line and what to use instead", () => {
    const report = evaluate([AXIOS_CHANGE]);

    expect(report.verdict).toBe("BLOCK");
    expect(report.summary).toBe("Breaks ADR-012 (One HTTP client). Fix it before merging.");
    expect(report.findings).toEqual([
      {
        id: expect.stringMatching(/^F-[0-9A-Z]{7}$/u) as string,
        key: "12|FORBIDDEN_IMPORT|axios|services/checkout/client.ts",
        rule: "FORBIDDEN_IMPORT",
        severity: "BLOCK",
        adr: { id: "ADR-012", title: "One HTTP client", pageId: "1012", version: 4 },
        changeId: "pr-1",
        filePath: "services/checkout/client.ts",
        lines: [{ number: 11, text: 'import axios from "axios";' }],
        lineCount: 1,
        message: "Imports axios, which ADR-012 forbids here.",
        fix: "Use @acme/http instead.",
        waiver: null,
      },
    ]);
  });

  it("does not flag a comment, a similar package or a removed import", () => {
    const report = evaluate([
      change("services/checkout/client.ts", [
        '-import axios from "axios";',
        "+// axios was removed, see ADR-012",
        '+import { http } from "@acme/http";',
        '+import retry from "axios-retry";',
      ]),
    ]);

    expect(report.verdict).toBe("PASS");
    expect(report.findings).toEqual([]);
    expect(report.summary).toBe("Nothing here breaks ADR-012.");
  });

  it("names every decision that a change breaks", () => {
    const report = evaluate([
      AXIOS_CHANGE,
      change("services/billing/total.ts", ["+const total = amount.toFixed(2);"]),
    ]);

    expect(report.verdict).toBe("BLOCK");
    expect(report.summary).toBe("Breaks ADR-012 and ADR-020. Fix each finding before merging.");
  });

  it("groups every use in one file into one finding", () => {
    const uses = Array.from({ length: 12 }, () => "+const total = amount.toFixed(2);");
    const [finding] = evaluate([change("services/billing/total.ts", uses)]).findings;

    expect(finding?.rule).toBe("FORBIDDEN_CODE");
    expect(finding?.lineCount).toBe(12);
    expect(finding?.lines).toHaveLength(10);
    expect(finding?.fix).toBe("Remove it, or ask Platform team to change ADR-020.");
  });

  it("warns when the approved import is dropped for a library no rule names", () => {
    const report = evaluate([
      change("services/checkout/client.ts", [
        '-import { http } from "@acme/http";',
        '+import ky from "ky";',
      ]),
    ]);

    expect(report.verdict).toBe("WARN");
    expect(report.summary).toBe("1 thing to look at before merging.");
    expect(report.findings[0]?.message).toBe(
      "Drops @acme/http and adds ky. ADR-012 asks for @acme/http here.",
    );
  });

  it("reports one finding when the library that replaces the approved one is forbidden", () => {
    const report = evaluate([
      change("services/checkout/client.ts", [
        '-import { http } from "@acme/http";',
        '+import axios from "axios";',
        '+import axiosRetry from "axios-retry";',
      ]),
    ]);

    expect(report.findings.map((finding) => finding.rule)).toEqual(["FORBIDDEN_IMPORT"]);
  });

  it("stays quiet when a file simply stops needing the approved import", () => {
    const report = evaluate([
      change("services/checkout/client.ts", [
        '-import { http } from "@acme/http";',
        "+const total = 3;",
      ]),
    ]);

    expect(report.verdict).toBe("PASS");
  });

  it("warns before any code exists when an issue cites a superseded ADR", () => {
    const report = evaluate([], { issue: { key: "SHOP-2", mentionedAdrIds: ["ADR-3"] } });

    expect(report.verdict).toBe("WARN");
    expect(report.findings[0]).toMatchObject({
      rule: "SUPERSEDED_ADR",
      adr: { id: "ADR-003" },
      filePath: null,
      message: "This issue cites ADR-003, which ADR-007 replaced.",
      fix: "Follow ADR-007 (date-fns for dates) and name it in the issue.",
    });
  });

  it("accepts a superseded citation when the issue also names the current ADR", () => {
    const issue = { key: "SHOP-2", mentionedAdrIds: ["ADR-003", "ADR-007"] };

    expect(evaluate([], { issue }).findings).toEqual([]);
  });

  it("follows a chain of replacements and survives a circular one", () => {
    const newest = { ...DATE_ADR, id: "ADR-030", title: "Temporal for dates" };
    const middle: AdrContract = { ...DATE_ADR, status: "Superseded", supersededBy: "ADR-030" };
    const issue = { key: "SHOP-2", mentionedAdrIds: ["ADR-003"] };

    const chained = evaluate([], { issue, adrs: [OLD_DATE_ADR, middle, newest] });
    expect(chained.findings[0]?.fix).toContain("ADR-030 (Temporal for dates)");

    const circular = { ...middle, supersededBy: "ADR-003" };
    expect(evaluate([], { issue, adrs: [OLD_DATE_ADR, circular] }).findings).toEqual([]);
  });

  it("enforces only accepted ADRs", () => {
    const proposed: AdrContract = { ...HTTP_ADR, status: "Proposed" };

    expect(evaluate([AXIOS_CHANGE], { adrs: [proposed] }).verdict).toBe("NOT_COVERED");
  });
});

describe("waivers", () => {
  it("clears one finding, keeps it visible, and leaves other files blocked", () => {
    const [finding] = evaluate([AXIOS_CHANGE]).findings;
    const waivers = [waive(finding?.key ?? "")];

    const waived = evaluate([AXIOS_CHANGE], { waivers });
    expect(waived.verdict).toBe("PASS");
    expect(waived.summary).toBe("1 finding accepted, nothing else open.");
    expect(waived.findings[0]?.waiver).toEqual(waivers[0]);

    const elsewhere = change("services/search/client.ts", ['+import axios from "axios";']);
    expect(evaluate([AXIOS_CHANGE, elsewhere], { waivers }).verdict).toBe("BLOCK");
  });
});

describe("what was not checked", () => {
  it("never passes an issue without a change", () => {
    expect(evaluate([]).verdict).toBe("NO_CHANGE");
    expect(evaluate([]).summary).toBe("No pull request or diff is linked to this issue yet.");
  });

  it("never passes a linked change it could not read", () => {
    const report = evaluate([change("services/a.ts", ["+const a = 1;"])], {
      unreadableChanges: [{ id: "pr-2", title: "acme/secret #2", reason: "It is private." }],
    });

    expect(report.verdict).toBe("WARN");
    expect(report.summary).toBe("1 thing to look at before merging.");
    expect(report.unreadableChanges).toEqual([
      { id: "pr-2", title: "acme/secret #2", reason: "It is private." },
    ]);
  });

  it("says when no accepted ADR covers the change", () => {
    const report = evaluate([change("tools/build.ts", ['+import axios from "axios";'])]);

    expect(report.verdict).toBe("NOT_COVERED");
    expect(report.summary).toBe("No accepted ADR covers the changed files.");
  });

  it("names an ADR that covers the files but holds nothing to check", () => {
    const prose = { ...HTTP_ADR, forbiddenImports: [], approvedImports: [] };
    const report = evaluate([AXIOS_CHANGE], { adrs: [prose] });

    expect(report.verdict).toBe("NOT_COVERED");
    expect(report.summary).toBe(
      "ADR-012 covers these files but has no rule to check, so read it yourself.",
    );
  });

  it("lists governed files whose language it cannot read, and ignores documents", () => {
    const report = evaluate([
      change("services/checkout/worker.ex", ["+HTTPoison.get(url)"]),
      change("services/checkout/README.md", ["+import axios from 'axios';"], { id: "pr-2" }),
    ]);

    expect(report.verdict).toBe("NOT_COVERED");
    expect(report.changes[0]?.uncheckedFiles).toEqual(["services/checkout/worker.ex"]);
    expect(report.summary).toContain("cannot read the language of 1 governed file");
  });
});

describe("the report as a whole", () => {
  it("shows which ADRs govern the change and whether the issue names them", () => {
    const report = evaluate([
      change("services/billing/client.ts", ['+import { http } from "@acme/http";']),
    ]);

    expect(report.governingAdrs).toEqual([
      expect.objectContaining({ id: "ADR-012", files: 1, hasRules: true, isMentioned: true }),
      expect.objectContaining({ id: "ADR-020", files: 1, hasRules: true, isMentioned: false }),
    ]);
  });

  it("gives each change its own verdict and the issue the worst of them", () => {
    const fine = change("services/search/a.ts", ["+const a = 1;"], { id: "pr-2" });
    const report = evaluate([fine, AXIOS_CHANGE]);

    expect(report.changes.map(({ id, verdict }) => [id, verdict])).toEqual([
      ["pr-2", "PASS"],
      ["pr-1", "BLOCK"],
    ]);
    expect(report.verdict).toBe("BLOCK");
  });

  it("is deterministic and does not depend on the order of the ADRs", () => {
    const changes = [
      change("services/billing/a.ts", ['+import got from "got";', "+const v = a.toFixed(2);"]),
    ];

    expect(evaluate(changes, { adrs: [...ADRS].reverse() })).toEqual(evaluate(changes));
  });

  it("checks a change of 20,000 lines in seconds", () => {
    const body = Array.from({ length: 20_000 }, (_, index) => `+const v${String(index)} = call();`);
    const started = performance.now();

    expect(evaluate([change("services/billing/big.ts", body)]).verdict).toBe("PASS");
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});
