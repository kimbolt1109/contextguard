import { describe, expect, it } from "vitest";

import { readReply } from "./bridge";

describe("readReply", () => {
  it("gives the answer, or stops with the reason the app gave", () => {
    expect(readReply({ ok: true, data: 3 })).toBe(3);
    expect(() =>
      readReply({ ok: false, error: { code: "NOT_FOUND", message: "SHOP-9 does not exist." } }),
    ).toThrow("SHOP-9 does not exist.");
  });
});
