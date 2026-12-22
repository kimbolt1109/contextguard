import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { ProcessorBuilder, validate, ValidationTypes } from "@forge/manifest";
import { parse } from "yaml";
import { beforeAll, describe, expect, it } from "vitest";

const MANIFEST_PATH = path.resolve("manifest.yml");
const MANIFEST_DIR = path.dirname(MANIFEST_PATH);
const VALID_ACTION_VERBS = new Set(["CREATE", "UPDATE", "DELETE", "TRIGGER", "GET"]);
const PLACEHOLDER_PATTERN = /TODO|FIXME|changeme|your-app|example\.com/u;

let manifest: Record<string, unknown>;

beforeAll(async () => {
  manifest = asRecord(parse(await readFile(MANIFEST_PATH, "utf8"))) ?? {};
});

describe("manifest.yml validity", () => {
  it("passes @forge/manifest validation apart from the app.rovo schema lag in the pinned validator", async () => {
    const result = await validate(false, MANIFEST_PATH);
    const problems = (result.errors ?? []).filter(
      (entry) =>
        (entry.level === "error" || entry.level === "warning") &&
        entry.message !== "app should NOT have additional property 'rovo'",
    );
    const knownSchemaLag = (result.errors ?? []).filter(
      (entry) => entry.message === "app should NOT have additional property 'rovo'",
    );

    // ADR 003: the pinned @forge/manifest 13.9.1 schema predates the required
    // app.rovo metadata, so that single error is expected until the validator
    // is upgraded. Any other validation problem still fails this test.
    expect(knownSchemaLag.length).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
    if (knownSchemaLag.length === 0) {
      expect(result.success).toBe(true);
    }
  });

  it("passes the checks of forge lint, which the validator skips after a schema error", async () => {
    const result = await ProcessorBuilder.instance()
      .withValidation(ValidationTypes.FULL)
      .withoutSchemaValidation()
      .build()
      .process(MANIFEST_PATH);

    expect(result.errors).toEqual([]);
  });

  it("declares app.rovo discovery metadata within the documented limits", () => {
    const app = asRecord(manifest.app);
    const rovo = asRecord(app?.rovo);
    const tag = asString(rovo?.tag) ?? "";
    const description = asString(rovo?.description) ?? "";
    const keywords = asArray(rovo?.keywords);

    expect(tag.length).toBeGreaterThan(0);
    expect(tag.length).toBeLessThanOrEqual(8);
    expect(description.length).toBeLessThanOrEqual(100);
    expect(keywords.length).toBeGreaterThan(0);
    const combined = keywords.reduce<number>(
      (total, keyword) => total + (asString(keyword) ?? "").length,
      0,
    );
    expect(combined).toBeLessThanOrEqual(50);
  });

  it("deploys the bundle the build writes, without another build step", () => {
    const app = asRecord(manifest.app);

    expect(asString(app?.id)).toMatch(/^ari:cloud:ecosystem::app\//u);
    expect(asRecord(app?.runtime)?.name).toBe("nodejs24.x");
    expect(app?.package).toEqual({ bundler: "manual@2026", path: "dist" });
  });

  it("asks only for the access its features use", () => {
    const permissions = asRecord(manifest.permissions);

    expect(asArray(permissions?.scopes)).toEqual([
      "read:jira-work",
      "write:jira-work",
      "search:confluence",
      "read:page:confluence",
      "write:page:confluence",
      "delete:page:confluence",
      "read:space:confluence",
      "read:label:confluence",
      "write:label:confluence",
      "storage:app",
    ]);
    expect(permissions?.external).toEqual({
      fetch: {
        backend: [
          { address: "https://github.com" },
          { address: "https://patch-diff.githubusercontent.com" },
          { address: "https://api.bitbucket.org" },
        ],
      },
    });
  });
});

describe("manifest.yml wiring", () => {
  it("resolves every Rovo agent action and MCP tool to a declared action", () => {
    const modules = asRecord(manifest.modules);
    const actions = declaredActions(modules);

    expect(actions.size).toBeGreaterThan(0);
    for (const [key, action] of actions) {
      expect(asString(action.actionVerb), `action ${key} actionVerb`).toBeDefined();
      expect(VALID_ACTION_VERBS.has(asString(action.actionVerb) ?? "")).toBe(true);
      expect(asString(action.function), `action ${key} function`).toBeDefined();
      expect(asString(action.description), `action ${key} description`).toBeDefined();
      expect(asString(action.actionVerb)).toBe(key === "waive-finding" ? "CREATE" : "GET");
    }

    for (const agent of asArray(modules?.["rovo:agent"])) {
      const record = asRecord(agent) ?? {};
      expect((asString(record.name) ?? "").length).toBeLessThanOrEqual(30);
      expect(asString(record.prompt)).toBeDefined();
      for (const starter of asArray(record.conversationStarters)) {
        expect((asString(starter) ?? "").length).toBeLessThanOrEqual(85);
      }
      const agentActions = asArray(record.actions);
      expect(agentActions).not.toHaveLength(0);
      for (const actionKey of agentActions) {
        expect(actions.has(asString(actionKey) ?? "")).toBe(true);
      }
    }

    for (const server of asArray(modules?.["rovo:mcp"])) {
      const tools = asArray(asRecord(server)?.tools);
      expect(tools).not.toHaveLength(0);
      for (const tool of tools) {
        // Tools for other AI clients only read. Accepting a finding stays with a person.
        expect(actions.get(asString(tool) ?? "")?.actionVerb).toBe("GET");
      }
    }
  });

  it("resolves every function handler to an export on the entrypoint", async () => {
    const modules = asRecord(manifest.modules);
    const indexModule = await import("@/index");
    const entrypoint = indexModule as unknown as Record<string, unknown>;

    expect(asArray(modules?.function)).not.toHaveLength(0);
    for (const definition of asArray(modules?.function)) {
      const handler = asString(asRecord(definition)?.handler) ?? "";
      const [moduleName, exportName] = handler.split(".");
      expect(moduleName).toBe("index");
      expect(exportName ?? "").not.toBe("");
      expect(entrypoint[exportName ?? ""]).toBeDefined();
    }
  });

  it("resolves every resource to an existing app path", () => {
    const resources = asArray(manifest.resources);

    expect(resources).not.toHaveLength(0);
    for (const resource of resources) {
      const resourcePath = asString(asRecord(resource)?.path) ?? "";
      expect(existsSync(path.resolve(MANIFEST_DIR, resourcePath)), resourcePath).toBe(true);
    }
  });

  it("leaves zero placeholders behind in the manifest and both apps", async () => {
    const files = [
      MANIFEST_PATH,
      ...(await collectSourceFiles(path.resolve("src"))),
      ...(await collectSourceFiles(path.resolve("../ui/src"))),
    ];
    const offenders: string[] = [];

    for (const file of files) {
      const contents = await readFile(file, "utf8");
      const match = PLACEHOLDER_PATTERN.exec(contents);
      if (match !== null) {
        offenders.push(`${path.relative(MANIFEST_DIR, file)}: ${match[0]}`);
      }
    }

    expect(offenders).toEqual([]);
  });
});

function declaredActions(
  modules: Record<string, unknown> | undefined,
): Map<string, Record<string, unknown>> {
  const actions = new Map<string, Record<string, unknown>>();
  for (const action of asArray(modules?.action)) {
    const record = asRecord(action) ?? {};
    const key = asString(record.key);
    if (key !== undefined) {
      actions.set(key, record);
    }
  }
  return actions;
}

async function collectSourceFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx|ya?ml|json)$/u.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
