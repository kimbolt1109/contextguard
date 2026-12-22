import { describe, expect, it } from "vitest";

import { getIssuePath, getPagePath } from "./links";

describe("links inside a site", () => {
  it("lead to a page and to an issue", () => {
    expect(getPagePath("123")).toBe("/wiki/pages/viewpage.action?pageId=123");
    expect(getIssuePath("SHOP-5")).toBe("/browse/SHOP-5");
  });

  it("cannot be bent into another address by what they are given", () => {
    expect(getPagePath("1&next=x")).toBe("/wiki/pages/viewpage.action?pageId=1%26next%3Dx");
    expect(getIssuePath("../admin")).toBe("/browse/..%2Fadmin");
  });
});
