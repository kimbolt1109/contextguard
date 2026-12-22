import type { Reply, ResolverAnswers } from "@contextguard/core";
import { invoke, rovo, router, view } from "@forge/bridge";

import { readReply, type Bridge } from "./bridge";

/** Connects the screens to the Jira or Confluence page around them. */
export async function createForgeBridge(): Promise<Bridge> {
  // Brings in Atlassian's colours, dark theme included. Without it the light fallbacks apply.
  view.theme.enable().catch(() => undefined);
  const { moduleKey, siteUrl } = await view.getContext();
  return {
    moduleKey,
    siteUrl,
    ask: async <Name extends keyof ResolverAnswers>(
      name: Name,
      payload: Readonly<Record<string, string>> = {},
    ) => readReply((await invoke(name, payload)) as Reply<ResolverAnswers[Name]>),
    open: (address) => void router.open(address),
    hasAgent: () => rovo.isEnabled().catch(() => false),
    askAgent: (question) =>
      rovo.open({
        type: "forge",
        agentKey: "contextguard-agent",
        agentName: "ContextGuard",
        prompt: question,
      }),
  };
}
