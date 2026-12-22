import { afterEach, describe, expect, it, vi } from "vitest";

import { createPreviewBridge } from "./previewBridge";

function openAt(search: string) {
  const assign = vi.fn();
  return {
    assign,
    bridge: createPreviewBridge({ search, origin: "http://127.0.0.1:5173", assign }),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("createPreviewBridge", () => {
  it("sends the issue or page of its address, as Jira and Confluence would", async () => {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({ ok: true, data: null }),
    );
    vi.stubGlobal("fetch", fetch);
    const { bridge } = openAt("?module=issue-check&issue=SHOP-5");

    expect(bridge.moduleKey).toBe("issue-check");
    expect(await bridge.ask("checkIssue")).toBeNull();
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("/api/resolvers/checkIssue");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      payload: {},
      context: { extension: { issue: { key: "SHOP-5" } } },
    });
  });

  it("turns links of a site into its own addresses", () => {
    const { bridge, assign } = openAt("");
    expect(bridge.moduleKey).toBe("home");

    bridge.open("/browse/SHOP-5");
    bridge.open("/wiki/pages/viewpage.action?pageId=77");
    bridge.open("https://github.com/acme/shop/pull/1");

    expect(assign.mock.calls.flat()).toEqual([
      "/?module=issue-check&issue=SHOP-5",
      "/?module=page-contract&page=77",
      "https://github.com/acme/shop/pull/1",
    ]);
  });
});
