import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import { AppError } from "@contextguard/core";

import type { ResolverHandlers } from "@/api/resolvers";
import type { ActionHandlers } from "@/api/rovoActions";
import { asObject } from "@/lib/json";
import type { Logger } from "@/lib/logger";

interface LocalApp {
  readonly resolvers: ResolverHandlers;
  readonly actions: ActionHandlers;
}

interface Answer {
  readonly status: number;
  readonly body: unknown;
}

const HANDLER_PATH = /^\/api\/(resolvers|actions)\/([A-Za-z]+)$/u;
const MAX_BODY_BYTES = 512 * 1024;

/** Serves the handlers Forge would call, for development and tests. It never ships. */
export function createLocalServer(app: LocalApp, logger: Logger): Server {
  return createServer((request, response) => {
    answerRequest(app, request).then(
      (answer) => sendJson(response, answer),
      (error: unknown) => sendJson(response, describeFailure(logger, error)),
    );
  });
}

async function answerRequest(app: LocalApp, request: IncomingMessage): Promise<Answer> {
  const method = request.method ?? "GET";
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  if (method === "GET" && pathname === "/health") {
    return { status: 200, body: { status: "ok" } };
  }

  const [, kind, name = ""] = HANDLER_PATH.exec(pathname) ?? [];
  if (method === "POST" && kind === "resolvers" && isNameIn(app.resolvers, name)) {
    const { payload, context } = asObject(await readJsonBody(request));
    return { status: 200, body: await app.resolvers[name]({ payload, context }) };
  }
  if (method === "POST" && kind === "actions" && isNameIn(app.actions, name)) {
    const { payload, context } = asObject(await readJsonBody(request));
    return { status: 200, body: await app.actions[name](payload, context) };
  }
  throw new AppError(`Nothing answers ${method} ${pathname}`, "NOT_FOUND", 404);
}

function isNameIn<T extends object>(handlers: T, name: string): name is keyof T & string {
  return Object.hasOwn(handlers, name);
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.from(chunk as Uint8Array);
    size += buffer.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new AppError("The request is larger than 512 KiB", "PAYLOAD_TOO_LARGE", 413);
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("The request is not valid JSON", "INVALID_JSON", 400);
  }
}

function describeFailure(logger: Logger, error: unknown): Answer {
  if (error instanceof AppError) {
    return {
      status: error.statusCode,
      body: { error: { code: error.code, message: error.message } },
    };
  }
  logger.error("local request failed", {
    reason: error instanceof Error ? error.message : "unknown",
  });
  return {
    status: 500,
    body: { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } },
  };
}

function sendJson(response: ServerResponse, { status, body }: Answer): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}
