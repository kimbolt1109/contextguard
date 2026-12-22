import type { AdrCatalog, DiffCheck } from "@contextguard/core";
import { describe, expect, it } from "vitest";

import { createFixtureAdapters } from "@/infrastructure/fixtureAdapters";

import { describeAdrsForAgent, describeCheckForAgent } from "./agentAnswer";
import { createGuardianService } from "./guardianService";
import { createPracticeDataService } from "./practiceData";

const SITE_URL = "https://shop.invalid";

async function checkPractice(): Promise<{ checks: DiffCheck[]; catalog: AdrCatalog }> {
  const { ports } = createFixtureAdapters();
  const guardian = createGuardianService({ ...ports, clock: { nowIso: () => "now" } });
  const { issues } = await createPracticeDataService(
    ports.practiceWorkspace,
    ports.practiceRecords,
  ).add({ projectId: "1", spaceId: "1" });
  return {
    checks: await Promise.all(issues.map(({ key }) => guardian.checkIssue(key))),
    catalog: await guardian.listAdrs(),
  };
}

function firstOf(checks: DiffCheck[]): DiffCheck {
  const [check] = checks;
  if (check === undefined) {
    throw new Error("the practice data has no issues");
  }
  return check;
}

describe("describeCheckForAgent", () => {
  it("gives each finding with its line, its fix and a link that works outside Atlassian", async () => {
    const answer = describeCheckForAgent(firstOf((await checkPractice()).checks), SITE_URL);

    expect(answer.verdict).toBe("BLOCK");
    expect(answer.findings[0]).toEqual({
      id: expect.stringMatching(/^F-[0-9A-Z]{7}$/u) as string,
      severity: "BLOCK",
      problem: "Imports axios, which ADR-901 forbids here.",
      fix: "Use @acme/http-client instead.",
      decision: "ADR-901 (One HTTP client for every service [Practice])",
      decisionPage: `${SITE_URL}/wiki/pages/viewpage.action?pageId=20001`,
      file: "services/checkout/paymentClient.ts",
      lines: ['1: import axios from "axios";'],
    });
    expect(answer.changesChecked).toEqual(["Diff in the description: BLOCK, 1 of 1 files checked"]);
  });

  it("says which decisions an issue leaves out, and says nothing of an issue for a diff", async () => {
    const check = firstOf((await checkPractice()).checks);
    const { report, isConfluenceConnected, unreadableAdrs, checkedAtIso } = check;
    const diffCheck: DiffCheck = { report, isConfluenceConnected, unreadableAdrs, checkedAtIso };

    expect(describeCheckForAgent(check).decisionsThatApply[0]).toBe(
      "ADR-901 (One HTTP client for every service [Practice]), not mentioned in the issue",
    );
    expect(describeCheckForAgent(diffCheck).decisionsThatApply[0]).toBe(
      "ADR-901 (One HTTP client for every service [Practice])",
    );
  });

  it("never lets an agent call an unconnected site a pass", async () => {
    const check = firstOf((await checkPractice()).checks);

    const answer = describeCheckForAgent({ ...check, isConfluenceConnected: false });

    expect(answer.verdict).toBe("CONFLUENCE_NOT_CONNECTED");
    expect(answer.summary).toContain("it checked nothing");
  });

  it("lists everything that was not checked, with the reason", async () => {
    const check = firstOf((await checkPractice()).checks);

    const answer = describeCheckForAgent({
      ...check,
      unreadableAdrs: [{ pageId: "1", title: "HTTP", reason: "It has no number." }],
      report: {
        ...check.report,
        unreadableChanges: [{ id: "x", title: "acme/shop #2", reason: "It is private." }],
        changes: check.report.changes.map((change) => ({
          ...change,
          uncheckedFiles: ["services/a.zig"],
        })),
      },
    });

    expect(answer.notChecked).toEqual([
      "acme/shop #2: It is private.",
      "services/a.zig: ContextGuard cannot read this language.",
      'Confluence page "HTTP": It has no number.',
    ]);
  });
});

describe("describeAdrsForAgent", () => {
  it("gives a coding agent only the accepted decisions that govern its file", async () => {
    const { catalog } = await checkPractice();

    const answer = describeAdrsForAgent(catalog, { path: "web/orders/page.tsx" }, SITE_URL);

    expect(answer.summary).toBe("1 decision applies to web/orders/page.tsx.");
    expect(answer.decisions).toMatchObject([
      { id: "ADR-904", forbiddenImports: ["moment"], useInstead: ["date-fns"] },
    ]);
  });

  it("finds a library in the old decision and in the one that replaced it", async () => {
    const { catalog } = await checkPractice();

    const answer = describeAdrsForAgent(catalog, { query: "MOMENT dates" });

    expect(answer.summary).toBe("2 decisions found.");
    expect(answer.decisions).toMatchObject([
      { id: "ADR-903", status: "Superseded", replacedBy: "ADR-904" },
      { id: "ADR-904", status: "Accepted", forbiddenImports: ["moment"] },
    ]);
  });

  it("says so when nothing applies or nothing can be read", () => {
    const empty: AdrCatalog = { isConnected: true, adrs: [], unreadable: [] };

    expect(describeAdrsForAgent(empty, { path: "a.ts" }).summary).toBe(
      "No decisions apply to a.ts.",
    );
    expect(describeAdrsForAgent({ ...empty, isConnected: false }, {}).summary).toContain(
      "cannot read Confluence",
    );
  });
});
