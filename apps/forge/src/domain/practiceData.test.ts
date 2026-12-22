import { SourceUnavailableError } from "@contextguard/core";
import { describe, expect, it } from "vitest";

import { createFixtureAdapters } from "@/infrastructure/fixtureAdapters";
import { createParagraph } from "@/lib/adfBuilder";
import { asList, asObject } from "@/lib/json";

import { createGuardianService } from "./guardianService";
import { createPracticeDataService } from "./practiceData";

const TARGET = { projectId: "1", spaceId: "1" };

function setUp() {
  const site = createFixtureAdapters();
  const { practiceWorkspace, practiceRecords } = site.ports;
  return {
    site,
    guardian: createGuardianService({ ...site.ports, clock: { nowIso: () => "now" } }),
    practiceData: createPracticeDataService(practiceWorkspace, practiceRecords),
  };
}

/** One more bullet under "Forbidden imports", typed the way a person would. */
function forbidAxiosRetry(body: unknown): unknown {
  const nodes = asList(asObject(body).content).map(asObject);
  const heading = nodes.findIndex(
    ({ content }) => asObject(asList(content)[0]).text === "Forbidden imports",
  );
  const bullet = { type: "listItem", content: [createParagraph("axios-retry")] };
  return {
    ...asObject(body),
    content: nodes.map((node, index) =>
      index === heading + 1 ? { ...node, content: [...asList(node.content), bullet] } : node,
    ),
  };
}

describe("practice data", () => {
  it("shows a blocked, a doubtful and a clean change, as its lessons say", async () => {
    const { guardian, practiceData } = setUp();

    const { issues, pages, isComplete } = await practiceData.add(TARGET);
    const checks = await Promise.all(issues.map(({ key }) => guardian.checkIssue(key)));

    expect(isComplete).toBe(true);
    expect(pages).toHaveLength(4);
    expect([...pages, ...issues].every(({ title }) => title.endsWith("[Practice]"))).toBe(true);
    expect(
      checks.map(({ report }) => [report.verdict, report.findings.map(({ rule }) => rule)]),
    ).toEqual([
      ["BLOCK", ["FORBIDDEN_IMPORT", "FORBIDDEN_CODE"]],
      ["WARN", ["SUPERSEDED_ADR"]],
      ["PASS", []],
    ]);
    expect(checks[0]?.report.governingAdrs.some(({ isMentioned }) => isMentioned)).toBe(false);
    expect((await guardian.listAdrs()).unreadable).toEqual([]);
  });

  it("shows one more finding after the edit the README asks for", async () => {
    const { site, guardian, practiceData } = setUp();
    const { adrPages } = site.ports;
    const { issues } = await practiceData.add(TARGET);
    const issueKey = issues[0]?.key ?? "";
    const guardianAfterEdit = createGuardianService({
      ...site.ports,
      adrPages: {
        ...adrPages,
        listAdrPages: async (knownPageIds) =>
          (await adrPages.listAdrPages(knownPageIds))?.map((page) =>
            page.title.startsWith("ADR-901")
              ? { ...page, body: forbidAxiosRetry(page.body) }
              : page,
          ) ?? null,
      },
      clock: { nowIso: () => "now" },
    });

    const before = (await guardian.checkIssue(issueKey)).report.findings;
    const after = (await guardianAfterEdit.checkIssue(issueKey)).report.findings;

    expect(before.map(({ message }) => message)).not.toContain(
      "Imports axios-retry, which ADR-901 forbids here.",
    );
    expect(after).toHaveLength(before.length + 1);
    expect(after.map(({ message }) => message)).toContain(
      "Imports axios-retry, which ADR-901 forbids here.",
    );
  });

  it("goes away completely, and leaves everything else alone", async () => {
    const { site, guardian, practiceData } = setUp();
    const mine = site.addIssue({ summary: "Real work" });
    const { issues } = await practiceData.add(TARGET);

    await practiceData.remove();

    expect(await practiceData.get()).toBeNull();
    expect((await guardian.listAdrs()).adrs).toEqual([]);
    await expect(guardian.checkIssue(issues[0]?.key ?? "")).rejects.toThrow("does not exist");
    expect((await guardian.checkIssue(mine)).issueKey).toBe(mine);
  });

  it("remembers what it made before a failure, so all of it can still be removed", async () => {
    const { site } = setUp();
    const { practiceWorkspace, practiceRecords } = site.ports;
    let created = 0;
    const practiceData = createPracticeDataService(
      {
        ...practiceWorkspace,
        createIssue: (...details) => {
          created += 1;
          return created === 2
            ? Promise.reject(new SourceUnavailableError("Jira is down."))
            : practiceWorkspace.createIssue(...details);
        },
      },
      practiceRecords,
    );

    await expect(practiceData.add(TARGET)).rejects.toThrow("Jira is down.");
    expect(await practiceData.get()).toMatchObject({
      isComplete: false,
      issues: [{ key: "SHOP-5" }],
    });

    await practiceData.remove();
    await expect(site.ports.issues.getIssue("SHOP-5")).rejects.toThrow("does not exist");
    expect(await site.ports.adrPages.listAdrPages([])).toEqual([]);
  });

  it("is never added twice", async () => {
    const { practiceData } = setUp();
    await practiceData.add(TARGET);

    await expect(practiceData.add(TARGET)).rejects.toThrow("Remove it first.");
  });

  it("offers the places it can go", async () => {
    expect(await setUp().practiceData.listTargets()).toEqual({
      projects: [{ id: "1", key: "SHOP", name: "Online shop" }],
      spaces: [{ id: "1", key: "ARCH", name: "Architecture" }],
    });
  });
});
