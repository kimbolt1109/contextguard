import { describe, expect, it } from "vitest";

import { looksLikeDiff, parseUnifiedDiff } from "./diff";

function lines(...text: string[]): string {
  return text.join("\n");
}

describe("parseUnifiedDiff", () => {
  it("numbers added and removed lines the way a reviewer sees them", () => {
    const diff = lines(
      "diff --git a/services/checkout/client.ts b/services/checkout/client.ts",
      "index 1111111..2222222 100644",
      "--- a/services/checkout/client.ts",
      "+++ b/services/checkout/client.ts",
      "@@ -40,4 +40,5 @@ export function pay() {",
      " const retries = 3;",
      '-import { http } from "@acme/http";',
      '+import axios from "axios";',
      "+const client = axios.create();",
      " ",
      " return client;",
      "@@ -90,2 +91,2 @@",
      "-old();",
      "+fresh();",
      " done();",
    );

    expect(parseUnifiedDiff(diff)).toEqual([
      {
        path: "services/checkout/client.ts",
        kind: "modified",
        addedLines: [
          { number: 41, text: 'import axios from "axios";' },
          { number: 42, text: "const client = axios.create();" },
          { number: 91, text: "fresh();" },
        ],
        removedLines: [
          { number: 41, text: 'import { http } from "@acme/http";' },
          { number: 90, text: "old();" },
        ],
      },
    ]);
  });

  it("recognises added, deleted and renamed files", () => {
    const diff = lines(
      "diff --git a/new.ts b/new.ts",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/new.ts",
      "@@ -0,0 +1 @@",
      "+export {};",
      "diff --git a/old.ts b/old.ts",
      "deleted file mode 100644",
      "--- a/old.ts",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-export {};",
      "diff --git a/before.ts b/after.ts",
      "similarity index 100%",
      "rename from before.ts",
      "rename to after.ts",
    );

    expect(parseUnifiedDiff(diff).map(({ path, kind }) => ({ path, kind }))).toEqual([
      { path: "new.ts", kind: "added" },
      { path: "old.ts", kind: "deleted" },
      { path: "after.ts", kind: "renamed" },
    ]);
  });

  it("keeps a removed SQL comment instead of reading it as a file header", () => {
    const diff = lines(
      "diff --git a/schema.sql b/schema.sql",
      "--- a/schema.sql",
      "+++ b/schema.sql",
      "@@ -1,2 +1,1 @@",
      "--- drop the old table",
      " select 1;",
    );

    expect(parseUnifiedDiff(diff)).toHaveLength(1);
    expect(parseUnifiedDiff(diff)[0]?.removedLines).toEqual([
      { number: 1, text: "-- drop the old table" },
    ]);
  });

  it("reads a plain diff -u without git headers", () => {
    const diff = lines(
      "--- src/a.py\t2026-12-01 10:00:00",
      "+++ src/a.py\t2026-12-02 10:00:00",
      "@@ -3 +3 @@",
      "-import requests",
      "+import httpx",
      "--- src/b.py\t2026-12-01 10:00:00",
      "+++ src/b.py\t2026-12-02 10:00:00",
      "@@ -7,0 +8 @@",
      "+import socket",
    );

    expect(parseUnifiedDiff(diff).map((file) => [file.path, file.addedLines])).toEqual([
      ["src/a.py", [{ number: 3, text: "import httpx" }]],
      ["src/b.py", [{ number: 8, text: "import socket" }]],
    ]);
  });

  it("does not count the no-newline marker, and stops at the end of a hunk", () => {
    const diff = lines(
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -1 +1,2 @@",
      "-one",
      "\\ No newline at end of file",
      "+one",
      "+two",
      "-- ",
      "2.47.0",
    );

    expect(parseUnifiedDiff(diff)[0]?.addedLines).toEqual([
      { number: 1, text: "one" },
      { number: 2, text: "two" },
    ]);
    expect(parseUnifiedDiff(diff)[0]?.removedLines).toHaveLength(1);
  });

  it("reports unknown line numbers when a pasted diff has no hunk headers", () => {
    const diff = lines("diff --git a/a.ts b/a.ts", '+import axios from "axios";');

    expect(parseUnifiedDiff(diff)[0]?.addedLines).toEqual([
      { number: null, text: 'import axios from "axios";' },
    ]);
  });

  it("reads quoted paths and paths with spaces", () => {
    const diff = lines(
      'diff --git "a/docs/caf\\303\\251.ts" "b/docs/caf\\303\\251.ts"',
      "diff --git a/my app/main.ts b/my app/main.ts",
    );

    expect(parseUnifiedDiff(diff).map((file) => file.path)).toEqual([
      "docs/caf\\303\\251.ts",
      "my app/main.ts",
    ]);
  });

  it("ignores hunks that belong to no file", () => {
    expect(parseUnifiedDiff("@@ -1 +1 @@\n+loose line")).toEqual([]);
  });
});

describe("looksLikeDiff", () => {
  it("tells a diff from prose and from ordinary code", () => {
    expect(looksLikeDiff("diff --git a/a.ts b/a.ts\n+const a = 1;")).toBe(true);
    expect(looksLikeDiff("--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-a\n+b")).toBe(true);
    expect(looksLikeDiff("We want to:\n- drop axios\n+ add the shared client")).toBe(false);
    expect(looksLikeDiff("const total = a + b;")).toBe(false);
  });
});
