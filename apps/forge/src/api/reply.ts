import { AppError, type Reply } from "@contextguard/core";
import { NeedsAuthenticationError } from "@forge/api";

import type { Logger } from "@/lib/logger";

const UNEXPECTED =
  "Something went wrong in ContextGuard. Try again, and tell the app's owner if it keeps happening.";

/**
 * The boundary where errors become answers. Only Forge's "needs authentication" error goes
 * through, because that is what makes Forge ask the user for consent.
 */
export async function toReply<T>(
  logger: Logger,
  name: string,
  run: () => Promise<T>,
): Promise<Reply<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof NeedsAuthenticationError) {
      throw error;
    }
    if (error instanceof AppError) {
      logger.warn("request refused", { name, code: error.code });
      return { ok: false, error: { code: error.code, message: error.message } };
    }
    logger.error("request failed", {
      name,
      reason: error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
    });
    return { ok: false, error: { code: "INTERNAL_ERROR", message: UNEXPECTED } };
  }
}
