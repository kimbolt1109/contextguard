import { beforeEach, describe, expect, it, vi } from "vitest";

import { createForgeBridge } from "./forgeBridge";

const forge = vi.hoisted(() => ({
  invoke: vi.fn(),
  router: { open: vi.fn(async () => undefined) },
  rovo: { open: vi.fn(async () => undefined), isEnabled: vi.fn(async () => true) },
  view: {
    getContext: async () => ({ moduleKey: "issue-check", siteUrl: "https://shop.invalid" }),
    theme: { enable: vi.fn(async () => undefined) },
  },
}));

vi.mock("@forge/bridge", () => forge);

beforeEach(() => vi.clearAllMocks());

describe("createForgeBridge", () => {
  it("knows which module is open, and takes over the colours of the site", async () => {
    const bridge = await createForgeBridge();

    expect(bridge.moduleKey).toBe("issue-check");
    expect(bridge.siteUrl).toBe("https://shop.invalid");
    expect(forge.view.theme.enable).toHaveBeenCalledOnce();
  });

  it("still works on a page that offers no theme", async () => {
    forge.view.theme.enable.mockRejectedValueOnce(new Error("no theme here"));

    await expect(createForgeBridge()).resolves.toMatchObject({ moduleKey: "issue-check" });
  });

  it("asks the app and unwraps its reply", async () => {
    const bridge = await createForgeBridge();
    forge.invoke.mockResolvedValueOnce({ ok: true, data: null });
    forge.invoke.mockResolvedValueOnce({ ok: false, error: { code: "X", message: "Not today." } });

    expect(await bridge.ask("getPracticeData")).toBeNull();
    await expect(bridge.ask("checkDiff", { diff: "x" })).rejects.toThrow("Not today.");
    expect(forge.invoke.mock.calls).toEqual([
      ["getPracticeData", {}],
      ["checkDiff", { diff: "x" }],
    ]);
  });

  it("opens pages and the agent through Atlassian", async () => {
    const bridge = await createForgeBridge();
    bridge.open("/browse/SHOP-5");
    await bridge.askAgent("Which decisions apply?");

    expect(forge.router.open).toHaveBeenCalledWith("/browse/SHOP-5");
    expect(forge.rovo.open).toHaveBeenCalledWith({
      type: "forge",
      agentKey: "contextguard-agent",
      agentName: "ContextGuard",
      prompt: "Which decisions apply?",
    });
  });

  it("treats a page that cannot say whether it has Rovo as one without it", async () => {
    const bridge = await createForgeBridge();
    forge.rovo.isEnabled.mockRejectedValueOnce(new Error("unsupported"));

    expect(await bridge.hasAgent()).toBe(false);
    expect(await bridge.hasAgent()).toBe(true);
  });
});
