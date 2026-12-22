import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createIssueCheck, HTTP_ADR } from "@/test/exampleData";
import { createFakeBridge } from "@/test/fakeBridge";

import { App } from "./App";

const ANSWERS = {
  checkIssue: createIssueCheck(),
  listAdrs: { isConnected: true, adrs: [HTTP_ADR], unreadable: [] },
  getPracticeData: null,
  describePage: { kind: "contract", adr: HTTP_ADR },
} as const;

describe("App", () => {
  it.each([
    ["issue-check", "Blocked"],
    ["home", "Your architecture decisions, checked on every issue"],
    ["page-contract", "ADR-12: One HTTP client"],
  ])("shows the right screen for the module %s", async (moduleKey, heading) => {
    render(<App bridge={createFakeBridge(ANSWERS, { moduleKey })} />);

    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("says so when a module has no screen", () => {
    render(<App bridge={createFakeBridge({}, { moduleKey: "new-module" })} />);

    expect(screen.getByText(/no screen called “new-module”/u)).toBeInTheDocument();
  });
});
