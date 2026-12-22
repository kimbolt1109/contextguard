import type { AdfNode } from "./adf";
import type { IssueText, PullRequestRef } from "./changeSources";
import type { Waiver } from "./driftReport";

export interface AdrPage {
  readonly pageId: string;
  readonly title: string;
  readonly version: number;
  readonly body: unknown;
}

/** Confluence pages that carry the `adr` label. */
export interface AdrPagesPort {
  /**
   * Oldest first, or null when the app may not read Confluence. Confluence needs a while to
   * index a new label, so pages known to carry it are asked for by id as well.
   */
  listAdrPages(knownPageIds: readonly string[]): Promise<AdrPage[] | null>;
  getPage(pageId: string): Promise<{ page: AdrPage; hasAdrLabel: boolean }>;
}

export interface JiraIssue {
  readonly key: string;
  readonly summary: string;
  readonly texts: readonly IssueText[];
}

export type IssuePermission = "BROWSE_PROJECTS" | "ADD_COMMENTS";

export interface JiraIssuesPort {
  getIssue(issueKey: string): Promise<JiraIssue>;
  hasPermission(issueKey: string, accountId: string, permission: IssuePermission): Promise<boolean>;
  addComment(issueKey: string, body: AdfNode): Promise<void>;
}

/** Public pull requests on GitHub and Bitbucket Cloud. */
export interface PullRequestDiffPort {
  loadDiff(pullRequest: PullRequestRef): Promise<string>;
}

export interface WaiverStorePort {
  listWaivers(issueKey: string): Promise<Waiver[]>;
  saveWaiver(issueKey: string, waiver: Waiver): Promise<void>;
  removeWaiver(issueKey: string, findingKey: string): Promise<void>;
}
