export type LogLevel = "debug" | "info" | "warn" | "error";

export interface Config {
  /** Only the local server uses this. Forge has no port to listen on. */
  readonly port: number;
  readonly logLevel: LogLevel;
}

const LOG_LEVELS: readonly LogLevel[] = ["debug", "info", "warn", "error"];

/** The only module that reads `process.env`. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawPort = env.APP_PORT ?? "3001";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`APP_PORT must be an integer between 0 and 65535, got "${rawPort}"`);
  }

  const rawLogLevel = env.APP_LOG_LEVEL ?? "info";
  const logLevel = LOG_LEVELS.find((level) => level === rawLogLevel);
  if (logLevel === undefined) {
    throw new Error(`APP_LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")}, got "${rawLogLevel}"`);
  }

  return { port, logLevel };
}
