import type { AddressInfo } from "node:net";

import type { IssueCheck, PracticeData, Reply } from "@contextguard/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createLocalServer } from "@/api/localServer";
import { createApp, type App } from "@/app";
import type { AgentAdrList, AgentCheck } from "@/domain/agentAnswer";
import { createFixtureAdapters, type FixtureSite } from "@/infrastructure/fixtureAdapters";
import { createLogger } from "@/lib/logger";

const ME = { accountId: "me" };
const REASON = "Agreed with the platform team until March.";

let site: FixtureSite;
let app: App;
let baseUrl: string;
let close: () => Promise<void>;

beforeEach(async () => {
  const logger = createLogger("error", () => undefined);
  site = createFixtureAdapters({ strangers: ["stranger"] });
  app = createApp(site.ports, logger);
  const server = createLocalServer(app, logger);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  close = () => new Promise((resolve) => void server.close(() => resolve()));
});

afterEach(() => close());

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return (await response.json()) as T;
}

async function ask<T>(resolver: string, payload: object = {}, issueKey?: string): Promise<T> {
  const context = { ...ME, extension: issueKey === undefined ? {} : { issue: { key: issueKey } } };
  const reply = await post<Reply<T>>(`/api/resolvers/${resolver}`, { payload, context });
  if (!reply.ok) {
    throw new Error(reply.error.message);
  }
  return reply.data;
}

function act<T>(action: string, inputs: object, account: string | null = "me"): Promise<T> {
  const context = account === null ? {} : { principal: { accountId: account } };
  return post<T>(`/api/actions/${action}`, { payload: inputs, context });
}

async function addPracticeData(): Promise<[blocked: string, warned: string, clean: string]> {
  const data = await ask<PracticeData>("addPracticeData", { projectId: "1", spaceId: "1" });
  const [blocked = "", warned = "", clean = ""] = data.issues.map(({ key }) => key);
  return [blocked, warned, clean];
}

describe("what a person does in Jira", () => {
  it("goes from practice data to an accepted finding and back to an empty site", async () => {
    const [blocked] = await addPracticeData();

    const before = await ask<IssueCheck>("checkIssue", {}, blocked);
    expect(before.report.verdict).toBe("BLOCK");
    const ids = before.report.findings.map(({ id }) => id);
    expect(ids).toHaveLength(2);

    await ask("waiveFinding", { findingId: ids[0], reason: REASON }, blocked);
    const after = await ask<IssueCheck>(
      "waiveFinding",
      { findingId: ids[1], reason: REASON },
      blocked,
    );
    expect(after.report.verdict).toBe("PASS");
    expect(after.report.findings.every(({ waiver }) => waiver?.reason === REASON)).toBe(true);

    const reopened = await ask<IssueCheck>("withdrawWaiver", { findingId: ids[0] }, blocked);
    expect(reopened.report.verdict).toBe("BLOCK");

    await ask("removePracticeData");
    expect(await ask("getPracticeData")).toBeNull();
    await expect(ask("checkIssue", {}, blocked)).rejects.toThrow("does not exist");
  });

  it("shows the verdict next to the panel's title before anyone opens it", async () => {
    const [blocked, warned, clean] = await addPracticeData();
    const statusOf = async (key: string) =>
      (await app.getPanelStatus({ extension: { issue: { key } } })).status.value;

    expect(await statusOf(blocked)).toEqual({ label: "Blocked", type: "removed" });
    expect(await statusOf(warned)).toEqual({ label: "Review", type: "moved" });
    expect(await statusOf(clean)).toEqual({ label: "No conflicts", type: "success" });
    expect(await statusOf("SHOP-404")).toEqual({ label: "Not checked", type: "default" });
  });

  it("only works on the issue that Atlassian says is open", async () => {
    const [blocked] = await addPracticeData();

    await expect(ask("checkIssue", { issueKey: blocked })).rejects.toThrow("Send a Jira issue key");
  });
});

describe("what an agent does", () => {
  it("finds the decisions first, then checks its own diff", async () => {
    await addPracticeData();

    const found = await act<AgentAdrList>("findAdrs", { path: "services/search/client.ts" });
    expect(found.decisions.map(({ id }) => id)).toEqual(["ADR-901", "ADR-904"]);

    const checked = await act<AgentCheck>("checkDiff", {
      diff: [
        "diff --git a/services/search/client.ts b/services/search/client.ts",
        "--- a/services/search/client.ts",
        "+++ b/services/search/client.ts",
        "@@ -1,0 +1,1 @@",
        '+import got from "got";',
      ].join("\n"),
    });
    expect(checked).toMatchObject({
      verdict: "BLOCK",
      findings: [{ problem: "Imports got, which ADR-901 forbids here." }],
    });
  });

  it("uses the open issue when the person names none", async () => {
    const [, warned] = await addPracticeData();

    const check = await act<AgentCheck>("checkIssue", {
      context: { jira: { issueKey: warned, url: `https://shop.invalid/browse/${warned}` } },
    });

    expect(check.verdict).toBe("WARN");
  });

  it("learns nothing about an issue the person may not see", async () => {
    const [blocked] = await addPracticeData();
    const hidden = { error: `${blocked} does not exist, or you may not see it.` };

    expect(await act("checkIssue", { issueKey: blocked }, "stranger")).toEqual(hidden);
    expect(await act("checkIssue", { issueKey: blocked, accountId: "me" }, "stranger")).toEqual(
      hidden,
    );
    expect(await act("checkIssue", { issueKey: blocked }, null)).toMatchObject({
      error: expect.stringContaining("needs to know who is asking") as string,
    });
  });

  it("accepts a finding for the person who asked, whatever name the model sends", async () => {
    const [blocked] = await addPracticeData();
    const check = await act<AgentCheck>("checkIssue", { issueKey: blocked });

    await act("waiveFinding", {
      issueKey: blocked,
      findingId: check.findings[0]?.id,
      reason: REASON,
      accountId: "somebody-else",
    });

    const { report } = await ask<IssueCheck>("checkIssue", {}, blocked);
    expect(report.findings[0]?.waiver).toMatchObject({ reason: REASON });
    const comments = JSON.stringify(site.readComments(blocked));
    expect(comments).toContain('"mention","attrs":{"id":"me"}');
    expect(comments).not.toContain("somebody-else");
  });
});

describe("the local server", () => {
  it("says it is up", async () => {
    expect(await (await fetch(`${baseUrl}/health`)).json()).toEqual({ status: "ok" });
  });

  it.each([
    ["/api/resolvers/constructor", {}, "NOT_FOUND"],
    ["/api/actions/nothing", {}, "NOT_FOUND"],
    ["/api/actions/findAdrs", "{", "INVALID_JSON"],
    ["/api/actions/checkDiff", { payload: "x".repeat(513 * 1024) }, "PAYLOAD_TOO_LARGE"],
  ])("refuses a bad request to %s", async (path, body, code) => {
    expect(await post(path, body)).toMatchObject({ error: { code } });
  });
});
