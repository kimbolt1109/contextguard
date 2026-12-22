import type { Reply, ResolverAnswers } from "@contextguard/core";

import { readReply, type Bridge } from "./bridge";

/**
 * Stands in for Jira and Confluence during development, and talks to the local server of
 * apps/forge. The address picks the screen, such as `/?module=issue-check&issue=SHOP-5`.
 */
export function createPreviewBridge(
  location: Pick<Location, "search" | "origin" | "assign"> = window.location,
): Bridge {
  const address = new URLSearchParams(location.search);
  const context = {
    accountId: "preview",
    extension: {
      issue: { key: address.get("issue") },
      content: { id: address.get("page") },
    },
  };
  return {
    moduleKey: address.get("module") ?? "home",
    siteUrl: location.origin,
    ask: async <Name extends keyof ResolverAnswers>(
      name: Name,
      payload: Readonly<Record<string, string>> = {},
    ) => {
      const response = await fetch(`/api/resolvers/${name}`, {
        method: "POST",
        body: JSON.stringify({ payload, context }),
      });
      return readReply((await response.json()) as Reply<ResolverAnswers[Name]>);
    },
    open: (target) => location.assign(toPreviewAddress(target)),
    hasAgent: () => Promise.resolve(false),
    askAgent: () => Promise.reject(new Error("Rovo is not part of the preview.")),
  };
}

function toPreviewAddress(target: string): string {
  const issueKey = /^\/browse\/([^/?]+)/u.exec(target)?.[1];
  if (issueKey !== undefined) {
    return `/?module=issue-check&issue=${issueKey}`;
  }
  const pageId = /[?&]pageId=(\d+)/u.exec(target)?.[1];
  return pageId === undefined ? target : `/?module=page-contract&page=${pageId}`;
}
