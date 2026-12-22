import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { builtinModules, createRequire } from "node:module";
import path from "node:path";

import type { Reply } from "@contextguard/core";
import { NeedsAuthenticationError } from "@forge/api";
import { parse } from "yaml";
import { beforeEach, describe, expect, it, vi } from "vitest";

const forge = vi.hoisted(() => ({
  respondAsUser: (async () => new Response("{}")) as (path: string) => Promise<Response>,
}));

vi.mock("@forge/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@forge/api")>();
  const request = (route: { value: string }) => forge.respondAsUser(route.value);
  return {
    ...actual,
    default: { asUser: () => ({ requestJira: request, requestConfluence: request }) },
  };
});

import * as entrypoint from "@/index";

const BUNDLE_PATH = path.resolve("dist/index.cjs");

async function readHandlerNames(): Promise<string[]> {
  const manifest = parse(await readFile("manifest.yml", "utf8")) as {
    modules: { function: { handler: string }[] };
  };
  return manifest.modules.function.map(({ handler }) => handler.replace(/^index\./u, ""));
}

function invoke(functionKey: string): Promise<Reply<unknown>> {
  return entrypoint.resolver(
    { call: { functionKey, payload: {} }, context: {} } as unknown as Parameters<
      typeof entrypoint.resolver
    >[0],
    { principal: { accountId: "me" } },
  ) as Promise<Reply<unknown>>;
}

beforeEach(() => {
  forge.respondAsUser = async () => new Response("{}");
});

describe("the functions Forge calls", () => {
  it("are exactly the ones the manifest names", async () => {
    expect(Object.keys(entrypoint).sort()).toEqual((await readHandlerNames()).sort());
  });

  it("let Forge ask for consent instead of reporting an error", async () => {
    forge.respondAsUser = () =>
      Promise.reject(new NeedsAuthenticationError("Authentication Required", "service"));

    await expect(invoke("listPracticeTargets")).rejects.toThrow(NeedsAuthenticationError);
  });

  it("explain a refusal in the words Atlassian used", async () => {
    forge.respondAsUser = async () =>
      new Response(JSON.stringify({ errorMessages: ["Your trial has ended."] }), { status: 402 });

    expect(await invoke("listPracticeTargets")).toEqual({
      ok: false,
      error: {
        code: "SOURCE_UNAVAILABLE",
        message: "Could not list your Jira projects. Your trial has ended.",
      },
    });
  });

  it("log a bug without showing its details to the person", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    forge.respondAsUser = () => Promise.reject(new RangeError("secret internals"));

    const reply = await invoke("listPracticeTargets");

    expect(JSON.stringify(reply)).toContain("Something went wrong in ContextGuard.");
    expect(JSON.stringify(reply)).not.toContain("secret internals");
    expect(log.mock.calls.join()).toContain("RangeError: secret internals");
    log.mockRestore();
  });
});

/** Forge uploads this file as it is, and its CLI does not notice a missing module. */
describe("the bundle that is deployed", () => {
  it("exports every handler and needs nothing that Node does not have", async () => {
    expect(existsSync(BUNDLE_PATH), "run the build before the tests").toBe(true);
    const bundle = createRequire(BUNDLE_PATH)(BUNDLE_PATH) as Record<string, unknown>;

    for (const name of await readHandlerNames()) {
      expect(typeof bundle[name], name).toBe("function");
    }
    const source = await readFile(BUNDLE_PATH, "utf8");
    const required = [...source.matchAll(/\brequire\("([^"]+)"\)/gu)].map(
      (match) => match[1] ?? "",
    );
    const missing = required.filter((name) => !builtinModules.includes(name.replace("node:", "")));
    expect(missing).toEqual([]);
  });
});
