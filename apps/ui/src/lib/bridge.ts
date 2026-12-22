import type { Reply, ResolverAnswers } from "@contextguard/core";

/** What the screens need from the Jira or Confluence page around them. */
export interface Bridge {
  /** Which module of the app's manifest is on screen. */
  readonly moduleKey: string;
  readonly siteUrl: string;
  /** Rejects with a message that can be shown as it is. */
  ask<Name extends keyof ResolverAnswers>(
    name: Name,
    payload?: Readonly<Record<string, string>>,
  ): Promise<ResolverAnswers[Name]>;
  /** Opens a path of this site, or a full address, in a new tab. */
  open(address: string): void;
  hasAgent(): Promise<boolean>;
  /** Opens Rovo with the ContextGuard agent and a question for it. */
  askAgent(question: string): Promise<void>;
}

export function readReply<T>(reply: Reply<T>): T {
  if (!reply.ok) {
    throw new Error(reply.error.message);
  }
  return reply.data;
}
