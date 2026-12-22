import type { PageContract as PageContractAnswer } from "@contextguard/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BridgeContext } from "@/lib/useBridge";
import { HTTP_ADR } from "@/test/exampleData";
import { createFakeBridge } from "@/test/fakeBridge";

import { PageContract } from "./PageContract";

function show(describePage: PageContractAnswer | Error): void {
  render(
    <BridgeContext value={createFakeBridge({ describePage })}>
      <PageContract />
    </BridgeContext>,
  );
}

describe("PageContract", () => {
  it("shows the rule it reads from a decision", async () => {
    show({ kind: "contract", adr: HTTP_ADR });

    expect(await screen.findByRole("heading")).toHaveTextContent("ADR-12: One HTTP client");
    expect(screen.getByText(/no imports of/u)).toHaveTextContent("axios or got");
    expect(screen.getByText(/checks this on every Jira issue/u)).toBeInTheDocument();
  });

  it("does not say it checks a decision that is no longer in force", async () => {
    show({
      kind: "contract",
      adr: { ...HTTP_ADR, status: "Superseded", supersededBy: "ADR-20" },
    });

    expect(await screen.findByText(/Replaced by ADR-20/u)).toBeInTheDocument();
    expect(screen.queryByText(/checks this on every Jira issue/u)).not.toBeInTheDocument();
  });

  it("says what to change on a decision it cannot read", async () => {
    show({ kind: "unreadable", title: "ADR-9", reason: "Add a Status line." });

    expect(await screen.findByText("Add a Status line.")).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Applies to" })).toBeInTheDocument();
  });

  it("explains itself on a page that is no decision", async () => {
    show({ kind: "unlabelled", title: "Lunch menu" });

    expect(await screen.findByRole("heading")).toHaveTextContent("does not check this page");
    expect(screen.getByRole("rowheader", { name: "Status" })).toBeInTheDocument();
  });

  it("offers another try when the page cannot be read", async () => {
    show(new Error("ContextGuard may not read this page."));

    expect(await screen.findByRole("alert")).toHaveTextContent("may not read this page");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
