import type { LogLevel } from "@/config";

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

const LEVEL_WEIGHT: Readonly<Record<LogLevel, number>> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export type LogSink = (line: string) => void;

/** Zero-dependency structured JSON logger. Configured once, in the entrypoint. */
export function createLogger(level: LogLevel, sink: LogSink = writeToConsole): Logger {
  const threshold = LEVEL_WEIGHT[level];

  const write = (
    entryLevel: LogLevel,
    message: string,
    fields: Record<string, unknown> | undefined,
  ): void => {
    if (LEVEL_WEIGHT[entryLevel] < threshold) {
      return;
    }
    sink(
      JSON.stringify({
        level: entryLevel,
        time: new Date().toISOString(),
        message,
        ...fields,
      }),
    );
  };

  return {
    debug: (message, fields) => write("debug", message, fields),
    info: (message, fields) => write("info", message, fields),
    warn: (message, fields) => write("warn", message, fields),
    error: (message, fields) => write("error", message, fields),
  };
}

/** `forge logs` only shows what goes through the console. */
function writeToConsole(line: string): void {
  console.log(line);
}
