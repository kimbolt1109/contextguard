import type {
  AdrPagesPort,
  JiraIssuesPort,
  PullRequestDiffPort,
  WaiverStorePort,
} from "@contextguard/core";

import type { PracticeRecordPort, PracticeWorkspacePort } from "@/domain/practiceData";

/** Everything outside the app. A real site and the in-memory one both provide this. */
export interface AppPorts {
  readonly issues: JiraIssuesPort;
  readonly adrPages: AdrPagesPort;
  readonly pullRequests: PullRequestDiffPort;
  readonly waivers: WaiverStorePort;
  readonly practiceRecords: PracticeRecordPort;
  readonly practiceWorkspace: PracticeWorkspacePort;
  /** The address of the site, so that answers can carry links that work outside Atlassian. */
  getSiteUrl(): Promise<string>;
}
