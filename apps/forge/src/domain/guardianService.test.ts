import { SourceUnavailableError } from "@contextguard/core";
import { describe, expect, it } from "vitest";

import {
  createFixtureAdapters,
  type FixtureOptions,
  type FixtureSite,
} from "@/infrastructure/fixtureAdapters";
import {
  createCodeBlock,
  createCodeList,
  createDocument,
  createHeading,
  createParagraph,
} from "@/lib/adfBuilder";

import { createGuardianService, type GuardianService } from "./guardianService";

const NOW = "2026-12-22T09:00:00.000Z";
const ME = "account-me";
const REASON = "The vendor library needs it until March.";
const FORBIDDEN = createDiff("services/checkout/client.ts", ['+import axios from "axios";']);
const ALLOWED = createDiff("services/checkout/client.ts", ['+import { http } from "@acme/http";']);
const ONE_HTTP_CLIENT = createDocument(
  createHeading("Status"),
  createParagraph("Accepted"),
  createHeading("Applies to"),
  createCodeList("services/**"),
  createHeading("Forbidden imports"),
  createCodeList("axios"),
  createHeading("Use instead"),
  createCodeList("@acme/http"),
);

interface Setup {
  readonly site: FixtureSite;
  readonly guardian: GuardianService;
  readonly adrPageId: string;
}

function setUp(options?: FixtureOptions): Setup {
  const site = createFixtureAdapters(options);
  const adrPageId = site.addPage("ADR-12: One HTTP client", ONE_HTTP_CLIENT);
  const guardian = createGuardianService({ ...site.ports, clock: { nowIso: () => NOW } });
  return { site, guardian, adrPageId };
}

function createDiff(path: string, lines: string[]): string {
  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -1,0 +1,${String(lines.length)} @@`,
    ...lines,
  ].join("\n");
}

function describeWith(...diffs: string[]): ReturnType<typeof createDocument> {
  return createDocument(
    createParagraph("Please review."),
    ...diffs.map((diff) => createCodeBlock(diff, "diff")),
  );
}

describe("checking an issue", () => {
  it("blocks a pasted diff that breaks a decision nobody mentioned", async () => {
    const { site, guardian, adrPageId } = setUp();
    const issueKey = site.addIssue({
      summary: "Retry payments",
      description: describeWith(FORBIDDEN),
    });

    const check = await guardian.checkIssue(issueKey);

    expect(check).toMatchObject({
      issueKey,
      issueSummary: "Retry payments",
      isConfluenceConnected: true,
      unreadableAdrs: [],
      checkedAtIso: NOW,
      report: { verdict: "BLOCK" },
    });
    expect(check.report.findings).toMatchObject([
      {
        rule: "FORBIDDEN_IMPORT",
        filePath: "services/checkout/client.ts",
        lines: [{ number: 1, text: 'import axios from "axios";' }],
        adr: { id: "ADR-12", pageId: adrPageId },
      },
    ]);
    expect(check.report.governingAdrs).toMatchObject([{ id: "ADR-12", isMentioned: false }]);
  });

  it("checks every linked pull request and lists the ones it could not read", async () => {
    const { site, guardian } = setUp({
      loadDiff: ({ number }) =>
        number === 1
          ? Promise.resolve(ALLOWED)
          : Promise.reject(new SourceUnavailableError("It is private or does not exist.", 404)),
    });
    const issueKey = site.addIssue({
      summary: "Checkout",
      description: createDocument(createParagraph("See https://github.com/acme/shop/pull/1")),
      links: ["https://bitbucket.org/acme/api/pull-requests/2"],
    });

    const { report } = await guardian.checkIssue(issueKey);

    expect(report.changes).toMatchObject([{ title: "acme/shop #1", verdict: "PASS" }]);
    expect(report.unreadableChanges).toMatchObject([
      { title: "acme/api #2", reason: "It is private or does not exist." },
    ]);
    expect(report.verdict).toBe("WARN");
  });

  it("raises a failure it did not expect instead of hiding it in the report", async () => {
    const { site, guardian } = setUp({ loadDiff: () => Promise.reject(new TypeError("bug")) });
    const issueKey = site.addIssue({
      summary: "Checkout",
      links: ["https://github.com/acme/shop/pull/1"],
    });

    await expect(guardian.checkIssue(issueKey)).rejects.toThrow(TypeError);
  });

  it("says which changes come after the first ten", async () => {
    const { site, guardian } = setUp();
    const diffs = Array.from({ length: 11 }, (_, index) =>
      createDiff(`services/file${String(index)}.ts`, ["+const ready = true;"]),
    );
    const issueKey = site.addIssue({ summary: "Many", description: describeWith(...diffs) });

    const { report } = await guardian.checkIssue(issueKey);

    expect(report.changes).toHaveLength(10);
    expect(report.unreadableChanges).toMatchObject([{ id: "diff-11" }]);
    expect(report.verdict).toBe("WARN");
  });

  it("counts a link to a decision's page as naming it, and ignores names inside code", async () => {
    const { site, guardian, adrPageId } = setUp();
    const named = site.addIssue({
      summary: "Checkout",
      description: describeWith(ALLOWED),
      links: [`https://shop.invalid/wiki/spaces/ARCH/pages/${adrPageId}/ADR-12`],
    });
    const onlyInCode = site.addIssue({
      summary: "Checkout",
      description: describeWith(createDiff("services/a.ts", ["+// ADR-12 says so"])),
    });

    const isMentioned = async (issueKey: string): Promise<boolean | undefined> =>
      (await guardian.checkIssue(issueKey)).report.governingAdrs[0]?.isMentioned;

    expect(await isMentioned(named)).toBe(true);
    expect(await isMentioned(onlyInCode)).toBe(false);
  });

  it("keeps enforcing the other decisions when one page has a mistake, and names that page", async () => {
    const { site, guardian } = setUp();
    site.addPage("Our HTTP client", createDocument(createParagraph("No number in the title")));
    site.addPage("ADR-012: Another client", ONE_HTTP_CLIENT);
    const issueKey = site.addIssue({ summary: "Pay", description: describeWith(FORBIDDEN) });

    const { report, unreadableAdrs } = await guardian.checkIssue(issueKey);

    expect(report.verdict).toBe("BLOCK");
    expect(unreadableAdrs.map(({ title }) => title)).toEqual([
      "Our HTTP client",
      "ADR-012: Another client",
    ]);
    expect(unreadableAdrs[1]?.reason).toContain('"One HTTP client" already uses ADR-12');
  });

  it("says that Confluence is not connected instead of passing the issue", async () => {
    const { site, guardian } = setUp({ isConfluenceConnected: false });
    const issueKey = site.addIssue({ summary: "Pay", description: describeWith(FORBIDDEN) });

    const check = await guardian.checkIssue(issueKey);

    expect(check.isConfluenceConnected).toBe(false);
    expect(check.report.verdict).toBe("NOT_COVERED");
  });

  it("gives a stranger the same answer for a hidden issue as for a missing one", async () => {
    const { site, guardian } = setUp({ strangers: ["stranger"] });
    const issueKey = site.addIssue({ summary: "Secret" });

    await expect(guardian.checkIssueAs("stranger", issueKey)).rejects.toThrow(
      `${issueKey} does not exist, or you may not see it.`,
    );
    await expect(guardian.checkIssueAs(ME, "SHOP-999")).rejects.toThrow(
      "SHOP-999 does not exist, or you may not see it.",
    );
    expect((await guardian.checkIssueAs(ME, issueKey)).issueKey).toBe(issueKey);
  });
});

describe("accepting a finding", () => {
  async function setUpBlocked(options?: FixtureOptions) {
    const setup = setUp(options);
    const issueKey = setup.site.addIssue({ summary: "Pay", description: describeWith(FORBIDDEN) });
    const { report } = await setup.guardian.checkIssue(issueKey);
    const findingId = report.findings[0]?.id ?? "";
    return { ...setup, issueKey, findingId };
  }

  it("records who accepted it and why, in a comment and in the report", async () => {
    const { site, guardian, issueKey, findingId } = await setUpBlocked();

    const after = await guardian.waiveFinding({
      issueKey,
      findingId: findingId.toLowerCase(),
      reason: `  ${REASON}\n`,
      accountId: ME,
    });

    expect(after.report.verdict).toBe("PASS");
    expect(after.report.findings[0]?.waiver).toEqual({
      findingKey: after.report.findings[0]?.key,
      reason: REASON,
      createdAtIso: NOW,
    });
    const comment = JSON.stringify(site.readComments(issueKey));
    expect(comment).toContain(REASON);
    expect(comment).toContain(`"mention","attrs":{"id":"${ME}"}`);
    expect((await guardian.checkIssue(issueKey)).report).toEqual(after.report);
  });

  it("can be undone, which the issue shows as well", async () => {
    const { site, guardian, issueKey, findingId } = await setUpBlocked();
    await guardian.waiveFinding({ issueKey, findingId, reason: REASON, accountId: ME });

    const after = await guardian.withdrawWaiver({ issueKey, findingId, accountId: ME });

    expect(after.report.verdict).toBe("BLOCK");
    expect(site.readComments(issueKey)).toHaveLength(2);
    await expect(guardian.withdrawWaiver({ issueKey, findingId, accountId: ME })).rejects.toThrow(
      `${findingId} is not accepted`,
    );
  });

  it("is refused for someone who may not comment, and leaves no trace", async () => {
    const { site, guardian, issueKey, findingId } = await setUpBlocked({ strangers: ["stranger"] });

    await expect(
      guardian.waiveFinding({ issueKey, findingId, reason: REASON, accountId: "stranger" }),
    ).rejects.toThrow("You need permission to comment");
    expect(site.readComments(issueKey)).toEqual([]);
    expect((await guardian.checkIssue(issueKey)).report.verdict).toBe("BLOCK");
  });

  it("changes nothing when Jira does not take the comment", async () => {
    const { site, issueKey, findingId } = await setUpBlocked();
    const guardian = createGuardianService({
      ...site.ports,
      issues: {
        ...site.ports.issues,
        addComment: () => Promise.reject(new SourceUnavailableError("Jira is down.")),
      },
      clock: { nowIso: () => NOW },
    });

    await expect(
      guardian.waiveFinding({ issueKey, findingId, reason: REASON, accountId: ME }),
    ).rejects.toThrow("Jira is down.");
    expect((await guardian.checkIssue(issueKey)).report.verdict).toBe("BLOCK");
  });

  it("needs a real reason, a known finding, and happens once", async () => {
    const { guardian, issueKey, findingId } = await setUpBlocked();
    const waive = (choice: { findingId?: string; reason?: string }) =>
      guardian.waiveFinding({ issueKey, findingId, reason: REASON, accountId: ME, ...choice });

    await expect(waive({ reason: "ok" })).rejects.toThrow("Say why");
    await expect(waive({ reason: "x".repeat(501) })).rejects.toThrow("under 500 characters");
    await expect(waive({ findingId: "F-NOPE" })).rejects.toThrow("has no finding F-NOPE");
    await waive({});
    await expect(waive({})).rejects.toThrow("is accepted already");
  });
});

describe("checking a diff that is on no issue", () => {
  it("applies the same rules", async () => {
    const { report } = await setUp().guardian.checkDiff(FORBIDDEN);

    expect(report.verdict).toBe("BLOCK");
    expect(report.findings).toMatchObject([{ rule: "FORBIDDEN_IMPORT" }]);
  });

  it("refuses text that is not a diff", async () => {
    await expect(setUp().guardian.checkDiff("please approve this")).rejects.toThrow(
      "Paste the output of git diff.",
    );
  });
});

describe("describing a Confluence page", () => {
  it("tells a readable decision, a broken one and an ordinary page apart", async () => {
    const { site, guardian, adrPageId } = setUp();
    const broken = site.addPage("HTTP client", createDocument(createParagraph("No number")));
    const ordinary = site.addPage("Lunch menu", createDocument(), false);

    expect(await guardian.describePage(adrPageId)).toMatchObject({
      kind: "contract",
      adr: { id: "ADR-12", forbiddenImports: ["axios"] },
    });
    expect(await guardian.describePage(broken)).toMatchObject({
      kind: "unreadable",
      title: "HTTP client",
      reason: expect.stringContaining("Put the ADR number in the page title") as string,
    });
    expect(await guardian.describePage(ordinary)).toEqual({
      kind: "unlabelled",
      title: "Lunch menu",
    });
  });
});
