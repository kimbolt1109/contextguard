import { describe, expect, it } from "vitest";

import { createPullRequestDiffs } from "./pullRequests";

const GITHUB = { host: "github", owner: "acme", repository: "shop", number: 7 } as const;
const BITBUCKET = { host: "bitbucket", owner: "acme", repository: "api", number: 9 } as const;

/** Answers each address with the next prepared response, and remembers what was asked. */
function prepare(...responses: (Response | Error)[]) {
  const urls: string[] = [];
  const port = createPullRequestDiffs((url, init) => {
    expect(init?.redirect).toBe("manual");
    urls.push(url);
    const next = responses.shift() ?? new Error("nothing prepared");
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  return { port, urls };
}

function redirectTo(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

describe("loading the diff of a pull request", () => {
  it("follows GitHub to the host that serves diffs", async () => {
    const target = "https://patch-diff.githubusercontent.com/raw/acme/shop/pull/7.diff";
    const { port, urls } = prepare(redirectTo(target), new Response("diff --git a/a b/a"));

    expect(await port.loadDiff(GITHUB)).toBe("diff --git a/a b/a");
    expect(urls).toEqual(["https://github.com/acme/shop/pull/7.diff", target]);
  });

  it("follows a relative redirect on Bitbucket", async () => {
    const { port, urls } = prepare(
      redirectTo("/2.0/repositories/acme/api/diff/abc..def"),
      new Response("diff"),
    );

    expect(await port.loadDiff(BITBUCKET)).toBe("diff");
    expect(urls).toEqual([
      "https://api.bitbucket.org/2.0/repositories/acme/api/pullrequests/9/diff",
      "https://api.bitbucket.org/2.0/repositories/acme/api/diff/abc..def",
    ]);
  });

  it.each(["https://evil.invalid/x", "http://github.com/x", "https://github.com.evil.invalid/x"])(
    "never follows a redirect to %s",
    async (target) => {
      const { port, urls } = prepare(redirectTo(target), new Response("diff"));

      await expect(port.loadDiff(GITHUB)).rejects.toThrow("It is not public.");
      expect(urls).toHaveLength(1);
    },
  );

  it("gives up on a redirect that never ends", async () => {
    const loop = Array.from({ length: 9 }, () => redirectTo("https://github.com/acme/loop"));
    const { port, urls } = prepare(...loop);

    await expect(port.loadDiff(GITHUB)).rejects.toThrow("keeps redirecting");
    expect(urls).toHaveLength(4);
  });

  it.each([
    [404, "It is private or does not exist. Paste its diff into a comment"],
    [429, "Too many requests were made just now."],
    [500, "Its server answered with status 500."],
  ])("explains status %i in words", async (status, reason) => {
    const { port } = prepare(new Response("no", { status }));

    await expect(port.loadDiff(GITHUB)).rejects.toThrow(reason);
  });

  it("explains a diff that is too large and a server that does not answer", async () => {
    await expect(
      prepare(new Response("x".repeat(2_000_001))).port.loadDiff(GITHUB),
    ).rejects.toThrow("larger than the 2 MB");
    await expect(prepare(new Error("timed out")).port.loadDiff(GITHUB)).rejects.toThrow(
      "github.com did not answer (timed out).",
    );
  });
});
