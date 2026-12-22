import { InvalidInputError, type Reply, type ResolverAnswers } from "@contextguard/core";
import Resolver from "@forge/resolver";

import { readIssueKey, readOptionalText, readText } from "@/api/payload";
import { toReply } from "@/api/reply";
import type { GuardianService } from "@/domain/guardianService";
import type { PracticeDataService } from "@/domain/practiceData";
import { asObject, readPath, type JsonObject } from "@/lib/json";
import type { Logger } from "@/lib/logger";

/** `payload` comes from the browser. `context` comes from Atlassian and can be trusted. */
export interface ResolverRequest {
  readonly payload?: unknown;
  readonly context?: unknown;
}

export type ResolverHandlers = {
  readonly [Name in keyof ResolverAnswers]: (
    request: ResolverRequest,
  ) => Promise<Reply<ResolverAnswers[Name]>>;
};

/** What the app's own screens can ask for. */
export function createResolverHandlers(
  guardian: GuardianService,
  practiceData: PracticeDataService,
  logger: Logger,
): ResolverHandlers {
  const answer =
    <T>(name: string, run: (payload: JsonObject, context: JsonObject) => Promise<T>) =>
    (request: ResolverRequest): Promise<Reply<T>> =>
      toReply(logger, name, () => run(asObject(request.payload), asObject(request.context)));

  return {
    checkIssue: answer("checkIssue", (_payload, context) =>
      guardian.checkIssue(readOpenIssue(context)),
    ),
    waiveFinding: answer("waiveFinding", (payload, context) =>
      guardian.waiveFinding({
        issueKey: readOpenIssue(context),
        findingId: readText(payload, "findingId", "the finding to accept"),
        reason: readText(payload, "reason", "a reason"),
        accountId: readAccountId(context),
      }),
    ),
    withdrawWaiver: answer("withdrawWaiver", (payload, context) =>
      guardian.withdrawWaiver({
        issueKey: readOpenIssue(context),
        findingId: readText(payload, "findingId", "the finding that is no longer accepted"),
        accountId: readAccountId(context),
      }),
    ),
    describePage: answer("describePage", (_payload, context) =>
      guardian.describePage(readText(readPath(context, "extension", "content"), "id", "a page")),
    ),
    listAdrs: answer("listAdrs", () => guardian.listAdrs()),
    checkDiff: answer("checkDiff", (payload) =>
      guardian.checkDiff(readText(payload, "diff", "the text of a diff")),
    ),
    getPracticeData: answer("getPracticeData", () => practiceData.get()),
    listPracticeTargets: answer("listPracticeTargets", () => practiceData.listTargets()),
    addPracticeData: answer("addPracticeData", (payload) =>
      practiceData.add({
        projectId: readText(payload, "projectId", "a Jira project"),
        spaceId: readText(payload, "spaceId", "a Confluence space"),
      }),
    ),
    removePracticeData: answer("removePracticeData", async () => {
      await practiceData.remove();
      return null;
    }),
  };
}

export function createForgeResolver(
  handlers: ResolverHandlers,
): ReturnType<Resolver["getDefinitions"]> {
  const resolver = new Resolver();
  for (const [name, handle] of Object.entries(handlers)) {
    resolver.define(name, handle);
  }
  return resolver.getDefinitions();
}

function readOpenIssue(context: JsonObject): string {
  return readIssueKey(readPath(context, "extension", "issue"), "key");
}

function readAccountId(context: JsonObject): string {
  const accountId = readOptionalText(context, "accountId");
  if (accountId === undefined) {
    throw new InvalidInputError("Sign in first, so the decision carries your name.");
  }
  return accountId;
}
