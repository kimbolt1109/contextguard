import { describe, expect, it } from "vitest";

import { findChangeSources } from "./changeSources";

describe("findChangeSources", () => {
  it("finds public pull requests once, however often an issue links them", () => {
    const sources = findChangeSources([
      {
        place: "the description",
        text: "See https://github.com/acme/shop/pull/42/files and https://bitbucket.org/acme/web/pull-requests/7/diff",
      },
      { place: "a comment", text: "Again: https://github.com/acme/shop/pull/42" },
    ]);

    expect(sources).toEqual([
      {
        kind: "pull-request",
        id: "github:acme/shop#42",
        title: "acme/shop #42",
        url: "https://github.com/acme/shop/pull/42",
        pullRequest: { host: "github", owner: "acme", repository: "shop", number: 42 },
      },
      {
        kind: "pull-request",
        id: "bitbucket:acme/web#7",
        title: "acme/web #7",
        url: "https://bitbucket.org/acme/web/pull-requests/7",
        pullRequest: { host: "bitbucket", owner: "acme", repository: "web", number: 7 },
      },
    ]);
  });

  it("turns each pasted diff into a change that says where it came from", () => {
    const diff = "diff --git a/a.ts b/a.ts\n+const a = 1;";

    expect(findChangeSources([{ place: "a comment", text: diff }])).toEqual([
      { kind: "pasted-diff", id: "diff-1", title: "Diff in a comment", diff },
    ]);
  });

  it("does not follow a link that only appears inside pasted code", () => {
    const diff = "diff --git a/a.ts b/a.ts\n+// https://github.com/acme/shop/pull/1";

    expect(findChangeSources([{ place: "a comment", text: diff }]).map(({ kind }) => kind)).toEqual(
      ["pasted-diff"],
    );
  });

  it("ignores other hosts, other pages and paths that try to escape the repository", () => {
    const text = [
      "https://github.com.evil.test/acme/shop/pull/1",
      "https://github.com/acme/shop/issues/1",
      "https://github.com/acme/../pull/1",
      "https://example.test/acme/shop/pull/1",
    ].join("\n");

    expect(findChangeSources([{ place: "the description", text }])).toEqual([]);
  });
});
