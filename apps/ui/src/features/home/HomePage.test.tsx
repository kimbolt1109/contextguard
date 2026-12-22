import type { PracticeData } from "@contextguard/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { BridgeContext } from "@/lib/useBridge";
import { AXIOS_DIFF, createIssueCheck, HTTP_ADR } from "@/test/exampleData";
import { createFakeBridge, type FakeBridge } from "@/test/fakeBridge";

import { HomePage } from "./HomePage";

const PRACTICE: PracticeData = {
  pages: [{ id: "77", title: "ADR-901" }],
  issues: [{ id: "5", key: "SHOP-5", title: "Retry payments", lesson: "It breaks two decisions." }],
  isComplete: true,
};
const TARGETS = {
  projects: [
    { id: "1", key: "OPS", name: "Operations" },
    { id: "2", key: "SHOP", name: "Shop" },
  ],
  spaces: [{ id: "7", key: "ARCH", name: "Architecture" }],
};

/** A site that remembers whether it has practice data. */
function createSite({
  practice = null,
  added = PRACTICE,
  failure,
}: {
  practice?: PracticeData | null;
  added?: PracticeData;
  failure?: Error;
} = {}): FakeBridge {
  let current = practice;
  return createFakeBridge({
    listAdrs: { isConnected: true, adrs: [HTTP_ADR], unreadable: [] },
    listPracticeTargets: TARGETS,
    getPracticeData: () => current,
    addPracticeData: () => {
      current = added;
      return failure ?? added;
    },
    removePracticeData: () => {
      current = null;
      return null;
    },
    checkDiff: createIssueCheck(),
  });
}

function show(bridge: FakeBridge): ReturnType<typeof userEvent.setup> {
  render(
    <BridgeContext value={bridge}>
      <HomePage />
    </BridgeContext>,
  );
  return userEvent.setup();
}

function countAsked(bridge: FakeBridge, name: string): number {
  return bridge.asked.filter(([asked]) => asked === name).length;
}

describe("practice data", () => {
  it("goes where the person says, and shows what to open next", async () => {
    const bridge = createSite();
    const user = show(bridge);

    await user.click(await screen.findByRole("button", { name: "Choose where to add it" }));
    await user.selectOptions(await screen.findByLabelText("Jira project"), "Shop (SHOP)");
    await user.click(screen.getByRole("button", { name: "Add practice data" }));

    await user.click(await screen.findByRole("link", { name: "SHOP-5: Retry payments" }));
    expect(bridge.opened).toEqual(["/browse/SHOP-5"]);
    expect(bridge.asked).toContainEqual(["addPracticeData", { projectId: "2", spaceId: "7" }]);
    expect(countAsked(bridge, "listAdrs")).toBe(2);
  });

  it("is removed only after a second click that says what will go", async () => {
    const bridge = createSite({ practice: PRACTICE });
    const user = show(bridge);

    await user.click(await screen.findByRole("button", { name: "Remove practice data" }));
    expect(screen.getByText(/deletes the 1 page and 1 issue/u)).toBeInTheDocument();
    expect(countAsked(bridge, "removePracticeData")).toBe(0);
    await user.click(screen.getByRole("button", { name: "Delete them" }));

    expect(
      await screen.findByRole("button", { name: "Choose where to add it" }),
    ).toBeInTheDocument();
    expect(countAsked(bridge, "removePracticeData")).toBe(1);
  });

  it("shows what was left behind when adding stops halfway", async () => {
    const user = show(
      createSite({
        added: { ...PRACTICE, issues: [], isComplete: false },
        failure: new Error("Could not create the issue. Summary is required."),
      }),
    );

    await user.click(await screen.findByRole("button", { name: "Choose where to add it" }));
    await user.click(await screen.findByRole("button", { name: "Add practice data" }));

    expect(await screen.findByText(/Adding stopped halfway/u)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Summary is required.");
    expect(screen.getByRole("button", { name: "Remove practice data" })).toBeInTheDocument();
  });

  it("says why it cannot be added when there is nowhere to put it", async () => {
    const user = show(
      createFakeBridge({
        listAdrs: { isConnected: true, adrs: [], unreadable: [] },
        getPracticeData: null,
        listPracticeTargets: { ...TARGETS, projects: [] },
      }),
    );

    await user.click(await screen.findByRole("button", { name: "Choose where to add it" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no Jira project");
  });
});

describe("checking a diff", () => {
  it("shows the same report as an issue, without a way to accept findings", async () => {
    const bridge = createSite();
    const user = show(bridge);

    await user.click(screen.getByLabelText(/Paste the output of git diff/u));
    await user.paste(AXIOS_DIFF);
    await user.click(screen.getByRole("button", { name: "Check diff" }));

    expect(await screen.findByRole("heading", { name: "Blocked" })).toBeInTheDocument();
    expect(screen.getByText("Use @acme/http instead.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Accept/u })).not.toBeInTheDocument();
    expect(bridge.asked).toContainEqual(["checkDiff", { diff: AXIOS_DIFF }]);
  });
});
