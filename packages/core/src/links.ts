/** Where a site keeps a Confluence page, relative to the site's address. */
export function getPagePath(pageId: string): string {
  return `/wiki/pages/viewpage.action?pageId=${encodeURIComponent(pageId)}`;
}

/** Where a site keeps a Jira issue, relative to the site's address. */
export function getIssuePath(issueKey: string): string {
  return `/browse/${encodeURIComponent(issueKey)}`;
}
