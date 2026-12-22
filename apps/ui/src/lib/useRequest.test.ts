import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useRequest } from "./useRequest";

describe("useRequest", () => {
  it("keeps the last answer while a later request fails", async () => {
    const { result } = renderHook(() => useRequest<string>());

    await act(async () => {
      expect(await result.current.run(async () => "first")).toBe(true);
    });
    await act(async () => {
      expect(await result.current.run(() => Promise.reject(new Error("offline")))).toBe(false);
    });

    expect(result.current).toMatchObject({ data: "first", error: "offline", isBusy: false });
  });

  it("ignores an answer that a newer request has overtaken", async () => {
    const { result } = renderHook(() => useRequest<string>());
    let answerSlowly: (value: string) => void = () => undefined;

    await act(async () => {
      const slow = result.current.run(
        () =>
          new Promise((resolve) => {
            answerSlowly = resolve;
          }),
      );
      await result.current.run(async () => "new");
      answerSlowly("old");
      await slow;
    });

    expect(result.current).toMatchObject({ data: "new", isBusy: false });
  });
});
