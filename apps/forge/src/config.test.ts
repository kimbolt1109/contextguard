import { describe, expect, it } from "vitest";

import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("defaults to the local port and info logging", () => {
    expect(loadConfig({})).toEqual({ port: 3001, logLevel: "info" });
  });

  it("reads an integer port from APP_PORT", () => {
    expect(loadConfig({ APP_PORT: "8080" }).port).toBe(8080);
  });

  it("rejects a non-numeric APP_PORT", () => {
    expect(() => loadConfig({ APP_PORT: "not-a-port" })).toThrow(/APP_PORT/u);
  });

  it("rejects an out-of-range APP_PORT", () => {
    expect(() => loadConfig({ APP_PORT: "70000" })).toThrow(/APP_PORT/u);
  });

  it("reads each supported APP_LOG_LEVEL", () => {
    expect(loadConfig({ APP_LOG_LEVEL: "debug" }).logLevel).toBe("debug");
    expect(loadConfig({ APP_LOG_LEVEL: "warn" }).logLevel).toBe("warn");
    expect(loadConfig({ APP_LOG_LEVEL: "error" }).logLevel).toBe("error");
  });

  it("rejects an unknown APP_LOG_LEVEL", () => {
    expect(() => loadConfig({ APP_LOG_LEVEL: "verbose" })).toThrow(/APP_LOG_LEVEL/u);
  });
});
