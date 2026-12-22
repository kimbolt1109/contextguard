import type { AdrCatalog as Catalog, AdrContract } from "@contextguard/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { BridgeContext } from "@/lib/useBridge";
import { HTTP_ADR } from "@/test/exampleData";
import { createFakeBridge } from "@/test/fakeBridge";

import { AdrCatalog } from "./AdrCatalog";
import { useAdrCatalog } from "./useAdrCatalog";

function CatalogScreen() {
  return <AdrCatalog {...useAdrCatalog()} />;
}

function show(catalog: Partial<Catalog>): void {
  const listAdrs = { isConnected: true, adrs: [], unreadable: [], ...catalog };
  render(
    <BridgeContext value={createFakeBridge({ listAdrs })}>
      <CatalogScreen />
    </BridgeContext>,
  );
}

describe("AdrCatalog", () => {
  it.each<[string, Partial<AdrContract>]>([
    ["In services/**: no imports of axios or got. Use @acme/http instead.", {}],
    [
      "In web/** and api/**: no imports of axios, and no a(, b( or c( in new code.",
      {
        pathScopes: ["web/**", "api/**"],
        forbiddenImports: ["axios"],
        forbiddenCode: ["a(", "b(", "c("],
        approvedImports: [],
      },
    ],
    ["In services/**: keep using @acme/http.", { forbiddenImports: [] }],
    ["In services/**: no rule a machine can check.", { forbiddenImports: [], approvedImports: [] }],
    ["Replaced by ADR-20.", { status: "Superseded", supersededBy: "ADR-20" }],
    ["Proposed, so ContextGuard does not check it.", { status: "Proposed" }],
  ])("says what a decision enforces: %s", async (rule, change) => {
    show({ adrs: [{ ...HTTP_ADR, ...change }] });

    const heading = await screen.findByRole("heading", { name: "ADR-12: One HTTP client" });
    expect(heading.parentElement).toHaveTextContent(rule);
    expect(heading.parentElement).toHaveTextContent("Owner: Platform team");
  });

  it("names the pages that need a fix, next to the decisions that work", async () => {
    show({
      adrs: [HTTP_ADR],
      unreadable: [{ pageId: "9", title: "Our database", reason: "Add a Status line." }],
    });

    const list = (await screen.findByRole("heading", { name: "Pages to fix" })).parentElement;
    expect(list).toHaveTextContent("Our database: Add a Status line.");
    expect(screen.getByRole("link", { name: "ADR-12: One HTTP client" })).toBeInTheDocument();
  });

  it("tells a new team how to start", async () => {
    show({});

    expect(await screen.findByText(/No decisions yet/u)).toBeInTheDocument();
    expect(screen.getByText(/How to write a decision/u)).toBeInTheDocument();
  });

  it("does not call a site without Confluence empty", async () => {
    show({ isConnected: false });

    expect(
      await screen.findByRole("heading", { name: "Confluence is not connected" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No decisions yet/u)).not.toBeInTheDocument();
  });

  it("finds a decision by a package in a long list", async () => {
    const user = userEvent.setup();
    const others = Array.from({ length: 8 }, (_, index) => ({
      ...HTTP_ADR,
      id: `ADR-${String(index + 20)}`,
      pageId: String(index + 20),
      forbiddenImports: [`library-${String(index)}`],
    }));
    show({ adrs: [HTTP_ADR, ...others] });

    await user.type(await screen.findByLabelText("Find a decision"), "GOT");
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
    await user.type(screen.getByLabelText("Find a decision"), "ham");
    expect(screen.getByText("No decision mentions “GOTham”.")).toBeInTheDocument();
  });
});
