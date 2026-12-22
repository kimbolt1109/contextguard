import { describe, expect, it } from "vitest";

import { countOf, joinWords } from "./driftSummary";

describe("words for a summary", () => {
  it("counts one thing without an s", () => {
    expect([0, 1, 2].map((count) => countOf(count, "page"))).toEqual([
      "0 pages",
      "1 page",
      "2 pages",
    ]);
  });

  it("joins names the way a sentence does", () => {
    expect(joinWords([])).toBe("");
    expect(joinWords(["A"])).toBe("A");
    expect(joinWords(["A", "B", "C"])).toBe("A, B and C");
    expect(joinWords(["A", "B"], "or")).toBe("A or B");
  });
});
