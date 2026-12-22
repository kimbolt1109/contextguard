import { describe, expect, it } from "vitest";

import { createLogger } from "./logger";

function collect(): { lines: string[]; sink: (line: string) => void } {
  const lines: string[] = [];
  return { lines, sink: (line) => lines.push(line) };
}

describe("createLogger", () => {
  it("writes structured JSON lines at or above the configured level", () => {
    const { lines, sink } = collect();
    const logger = createLogger("warn", sink);

    logger.debug("debug message");
    logger.info("info message");
    logger.warn("warn message", { issueKey: "CG-101" });
    logger.error("error message");

    expect(lines).toHaveLength(2);
    const warn = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(warn).toMatchObject({ level: "warn", message: "warn message", issueKey: "CG-101" });
    expect(String(warn.time)).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
    expect(JSON.parse(lines[1] ?? "{}")).toMatchObject({
      level: "error",
      message: "error message",
    });
  });

  it("writes every level when configured for debug", () => {
    const { lines, sink } = collect();
    const logger = createLogger("debug", sink);

    logger.debug("one");
    logger.info("two");
    logger.warn("three");
    logger.error("four");

    expect(lines).toHaveLength(4);
    expect(lines.map((line) => (JSON.parse(line) as { level: string }).level)).toEqual([
      "debug",
      "info",
      "warn",
      "error",
    ]);
  });
});
