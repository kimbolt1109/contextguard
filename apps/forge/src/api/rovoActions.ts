import { InvalidInputError } from "@contextguard/core";

import { readIssueKey, readOptionalText, readText } from "@/api/payload";
import { toReply } from "@/api/reply";
import {
  describeAdrsForAgent,
  describeCheckForAgent,
  type AgentAdrList,
  type AgentCheck,
} from "@/domain/agentAnswer";
import type { GuardianService } from "@/domain/guardianService";
import { asObject, readPath, type JsonObject } from "@/lib/json";
import type { Logger } from "@/lib/logger";

export interface ActionFailure {
  readonly error: string;
}

type ActionHandler<T> = (payload: unknown, context?: unknown) => Promise<T | ActionFailure>;

/** What Rovo and other agents can call. The same rules run here as in the Jira panel. */
export interface ActionHandlers {
  readonly checkIssue: ActionHandler<AgentCheck>;
  readonly checkDiff: ActionHandler<AgentCheck>;
  readonly findAdrs: ActionHandler<AgentAdrList>;
  readonly waiveFinding: ActionHandler<AgentCheck>;
}

/**
 * The inputs are written by a language model, so they never decide who is asking. The
 * account comes from the second argument, which Atlassian fills in.
 */
export function createActionHandlers(
  guardian: GuardianService,
  getSiteUrl: () => Promise<string>,
  logger: Logger,
): ActionHandlers {
  const handle =
    <T>(
      name: string,
      run: (inputs: JsonObject, context: JsonObject) => Promise<T>,
    ): ActionHandler<T> =>
    async (payload, context) => {
      const reply = await toReply(logger, name, () => run(asObject(payload), asObject(context)));
      return reply.ok ? reply.data : { error: reply.error.message };
    };

  return {
    checkIssue: handle("check-issue", async (inputs, context) => {
      const [check, siteUrl] = await Promise.all([
        guardian.checkIssueAs(readAccountId(context), readChosenIssue(inputs)),
        getSiteUrl(),
      ]);
      return describeCheckForAgent(check, siteUrl);
    }),

    checkDiff: handle("check-diff", async (inputs) => {
      const [check, siteUrl] = await Promise.all([
        guardian.checkDiff(readText(inputs, "diff", "the text of a diff")),
        getSiteUrl(),
      ]);
      return describeCheckForAgent(check, siteUrl);
    }),

    findAdrs: handle("find-adrs", async (inputs) => {
      const [catalog, siteUrl] = await Promise.all([guardian.listAdrs(), getSiteUrl()]);
      const path = readOptionalText(inputs, "path");
      return describeAdrsForAgent(
        catalog,
        { path, query: readOptionalText(inputs, "query") },
        siteUrl,
      );
    }),

    waiveFinding: handle("waive-finding", async (inputs, context) => {
      const [check, siteUrl] = await Promise.all([
        guardian.waiveFinding({
          issueKey: readChosenIssue(inputs),
          findingId: readText(inputs, "findingId", "the id of a finding, such as F-1A2B3C4"),
          reason: readText(inputs, "reason", "the reason this is fine"),
          accountId: readAccountId(context),
        }),
        getSiteUrl(),
      ]);
      return describeCheckForAgent(check, siteUrl);
    }),
  };
}

/** The issue the agent named, or else the one that is open next to the chat. */
function readChosenIssue(inputs: JsonObject): string {
  return readOptionalText(inputs, "issueKey") === undefined
    ? readIssueKey(readPath(inputs, "context", "jira"), "issueKey")
    : readIssueKey(inputs, "issueKey");
}

function readAccountId(context: JsonObject): string {
  const accountId =
    readOptionalText(readPath(context, "principal"), "accountId") ??
    readOptionalText(context, "accountId");
  if (accountId === undefined) {
    throw new InvalidInputError("ContextGuard needs to know who is asking. Sign in and try again.");
  }
  return accountId;
}
