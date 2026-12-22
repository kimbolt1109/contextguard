import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { BridgeContext } from "@/lib/useBridge";
import { createIssueCheck } from "@/test/exampleData";
import { createFakeBridge, type FakeBridge } from "@/test/fakeBridge";

import { DriftPanel } from "./DriftPanel";

const REASON = "The vendor library needs it until March.";
const PAGE = "/wiki/pages/viewpage.action?pageId=12";

function show(bridge: FakeBridge): ReturnType<typeof userEvent.setup> {
  render(
    <BridgeContext value={bridge}>
      <DriftPanel />
    </BridgeContext>,
  );
  return userEvent.setup();
}

function findVerdict(name: string): Promise<HTMLElement> {
  return screen.findByRole("heading", { level: 2, name });
}

function createAcceptedCheck() {
  const [finding] = createIssueCheck().report.findings;
  const waiver = {
    findingKey: finding?.key ?? "",
    reason: REASON,
    createdAtIso: "2026-12-22T09:00:00.000Z",
  };
  return { findingId: finding?.id, accepted: createIssueCheck({ waivers: [waiver] }) };
}

describe("a change that breaks a decision", () => {
  it("shows the line, the fix and the way to the decision", async () => {
    const bridge = createFakeBridge({ checkIssue: createIssueCheck() });
    const user = show(bridge);

    expect(await findVerdict("Blocked")).toBeInTheDocument();
    const finding = screen.getByText("Imports axios, which ADR-12 forbids here.").closest("li");
    expect(finding).toHaveTextContent('services/pay.ts7import axios from "axios";');
    expect(finding).toHaveTextContent("Use @acme/http instead.");

    const [link] = screen.getAllByRole("link", { name: "ADR-12: One HTTP client" });
    expect(link).toHaveAttribute("href", `https://shop.invalid${PAGE}`);
    await user.click(link as HTMLElement);
    expect(bridge.opened).toEqual([PAGE]);
  });

  it("can be accepted with a reason, and that can be undone", async () => {
    const { findingId, accepted } = createAcceptedCheck();
    const bridge = createFakeBridge({
      checkIssue: createIssueCheck(),
      waiveFinding: accepted,
      withdrawWaiver: createIssueCheck(),
    });
    const user = show(bridge);

    await user.click(await screen.findByRole("button", { name: "Accept with a reason" }));
    await user.type(screen.getByLabelText("Why is this fine here?"), REASON);
    await user.click(screen.getByRole("button", { name: "Accept" }));

    expect(await findVerdict("No conflicts")).toBeInTheDocument();
    expect(screen.getByText(`Accepted on 22 Dec 2026: “${REASON}”`)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await findVerdict("Blocked")).toBeInTheDocument();
    expect(bridge.asked.slice(1)).toEqual([
      ["waiveFinding", { findingId, reason: REASON }],
      ["withdrawWaiver", { findingId }],
    ]);
  });

  it("keeps the reason someone wrote when the app refuses it", async () => {
    const refusal = "You need permission to comment on SHOP-5 to do that.";
    const user = show(
      createFakeBridge({ checkIssue: createIssueCheck(), waiveFinding: new Error(refusal) }),
    );

    await user.click(await screen.findByRole("button", { name: "Accept with a reason" }));
    await user.type(screen.getByLabelText("Why is this fine here?"), REASON);
    await user.click(screen.getByRole("button", { name: "Accept" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(refusal);
    expect(screen.getByLabelText("Why is this fine here?")).toHaveValue(REASON);
    expect(await findVerdict("Blocked")).toBeInTheDocument();
  });
});

describe("what the panel says about its own limits", () => {
  it("never shows a pass while Confluence is not connected", async () => {
    show(createFakeBridge({ checkIssue: createIssueCheck({}, { isConfluenceConnected: false }) }));

    expect(await findVerdict("Confluence is not connected")).toBeInTheDocument();
    expect(screen.getByText(/so nothing was checked/u)).toBeInTheDocument();
    expect(screen.queryByText("No conflicts")).not.toBeInTheDocument();
  });

  it("explains how to give it a change to check", async () => {
    show(createFakeBridge({ checkIssue: createIssueCheck({ changes: [] }) }));

    expect(await findVerdict("No change linked")).toBeInTheDocument();
    expect(screen.getByText(/paste a diff in a code block/u)).toBeInTheDocument();
  });

  it("lists what it could not check, and why", async () => {
    const url = "https://github.com/acme/secret/pull/2";
    const bridge = createFakeBridge({
      checkIssue: createIssueCheck(
        {
          unreadableChanges: [{ id: "2", title: "acme/secret #2", url, reason: "It is private." }],
        },
        { unreadableAdrs: [{ pageId: "9", title: "Our database", reason: "It has no number." }] },
      ),
    });
    const user = show(bridge);

    const list = (await screen.findByRole("heading", { name: "Not checked" })).parentElement;
    expect(list).toHaveTextContent("acme/secret #2: It is private.");
    expect(list).toHaveTextContent("The page Our database: It has no number.");
    await user.click(screen.getByRole("link", { name: "acme/secret #2" }));
    expect(bridge.opened).toEqual([url]);
  });

  it("shows what it checked, and which decisions the issue leaves out", async () => {
    show(createFakeBridge({ checkIssue: createIssueCheck() }));

    const summary = await screen.findByText("Checked 1 change against 1 decision");
    expect(summary.parentElement).toHaveTextContent("Diff in the description: checked 1 of 1 file");
    expect(summary.parentElement).toHaveTextContent("which this issue does not mention");
  });
});

describe("checking again", () => {
  it("offers another try when the first one fails", async () => {
    const answers = [new Error("Jira did not answer."), createIssueCheck()];
    const user = show(
      createFakeBridge({ checkIssue: () => answers.shift() ?? new Error("asked too often") }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Jira did not answer.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await findVerdict("Blocked")).toBeInTheDocument();
  });

  it("shows a fix as soon as the issue has one", async () => {
    const answers = [createIssueCheck(), createIssueCheck({ changes: [] })];
    const user = show(
      createFakeBridge({ checkIssue: () => answers.shift() ?? new Error("asked too often") }),
    );

    await findVerdict("Blocked");
    await user.click(screen.getByRole("button", { name: "Check again" }));
    expect(await findVerdict("No change linked")).toBeInTheDocument();
  });
});

describe("the way to the agent", () => {
  it("asks Rovo about this issue", async () => {
    const bridge = createFakeBridge({ checkIssue: createIssueCheck() }, { hasAgent: true });
    const user = show(bridge);

    await user.click(await screen.findByRole("button", { name: "Ask Rovo" }));

    expect(bridge.agentQuestions).toEqual([
      "What do I change so that SHOP-5 follows our architecture decisions?",
    ]);
  });

  it("is not offered on a site without Rovo", async () => {
    show(createFakeBridge({ checkIssue: createIssueCheck() }));

    await findVerdict("Blocked");
    expect(screen.queryByRole("button", { name: "Ask Rovo" })).not.toBeInTheDocument();
  });
});
