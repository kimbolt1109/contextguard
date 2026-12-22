import {
  NotFoundError,
  SourceUnavailableError,
  type AdrPage,
  type PracticeData,
  type PullRequestDiffPort,
  type Waiver,
} from "@contextguard/core";

import type { AppPorts } from "@/domain/appPorts";
import { readIssueTexts, type IssueDocuments } from "@/domain/issueTexts";

interface StoredIssue extends IssueDocuments {
  readonly id: string;
  readonly key: string;
  readonly summary: string;
}

interface StoredPage {
  readonly page: AdrPage;
  readonly hasAdrLabel: boolean;
}

export interface FixtureOptions {
  readonly loadDiff?: PullRequestDiffPort["loadDiff"];
  /** Accounts that may neither see nor comment on any issue. */
  readonly strangers?: readonly string[];
  readonly isConfluenceConnected?: boolean;
}

export interface FixtureSite {
  readonly ports: AppPorts;
  /** Gives the key of the new issue. */
  addIssue(issue: Partial<IssueDocuments> & { readonly summary: string }): string;
  /** Gives the id of the new page, which carries the `adr` label unless told otherwise. */
  addPage(title: string, body: unknown, hasAdrLabel?: boolean): string;
  readComments(issueKey: string): readonly unknown[];
}

/** A Jira and a Confluence in memory, for tests and for working without an account. */
export function createFixtureAdapters(options: FixtureOptions = {}): FixtureSite {
  const { strangers = [], isConfluenceConnected = true } = options;
  const loadDiff =
    options.loadDiff ??
    (() => Promise.reject(new SourceUnavailableError("The in-memory site has no network.")));
  const issues = new Map<string, StoredIssue>();
  const pages = new Map<string, StoredPage>();
  const waivers = new Map<string, readonly Waiver[]>();
  let practiceData: PracticeData | null = null;
  let lastNumber = 0;

  const addIssue: FixtureSite["addIssue"] = ({
    summary,
    description = null,
    comments = [],
    links = [],
  }) => {
    lastNumber += 1;
    const key = `SHOP-${String(lastNumber)}`;
    issues.set(key, {
      id: String(10_000 + lastNumber),
      key,
      summary,
      description,
      comments,
      links,
    });
    return key;
  };

  const addPage: FixtureSite["addPage"] = (title, body, hasAdrLabel = true) => {
    lastNumber += 1;
    const pageId = String(20_000 + lastNumber);
    pages.set(pageId, { page: { pageId, title, version: 1, body }, hasAdrLabel });
    return pageId;
  };

  const findIssue = (issueKey: string): StoredIssue => {
    const issue = issues.get(issueKey);
    if (issue === undefined) {
      throw new NotFoundError(`${issueKey} does not exist, or ContextGuard may not see it.`);
    }
    return issue;
  };

  const findPage = (pageId: string): StoredPage => {
    const stored = pages.get(pageId);
    if (stored === undefined) {
      throw new NotFoundError("ContextGuard may not read this page.");
    }
    return stored;
  };

  const ports: AppPorts = {
    issues: {
      getIssue: async (issueKey) => {
        const issue = findIssue(issueKey);
        return { key: issue.key, summary: issue.summary, texts: readIssueTexts(issue) };
      },
      hasPermission: async (issueKey, accountId) =>
        issues.has(issueKey) && !strangers.includes(accountId),
      addComment: async (issueKey, body) => {
        const issue = findIssue(issueKey);
        issues.set(issueKey, { ...issue, comments: [body, ...issue.comments] });
      },
    },
    adrPages: {
      listAdrPages: async (knownPageIds) =>
        isConfluenceConnected
          ? [...pages.values()]
              .filter(({ page, hasAdrLabel }) => hasAdrLabel || knownPageIds.includes(page.pageId))
              .map(({ page }) => page)
          : null,
      getPage: async (pageId) => findPage(pageId),
    },
    pullRequests: { loadDiff },
    waivers: {
      listWaivers: async (issueKey) => [...(waivers.get(issueKey) ?? [])],
      saveWaiver: async (issueKey, waiver) => {
        waivers.set(issueKey, [...(waivers.get(issueKey) ?? []), waiver]);
      },
      removeWaiver: async (issueKey, findingKey) => {
        const kept = (waivers.get(issueKey) ?? []).filter(
          (waiver) => waiver.findingKey !== findingKey,
        );
        waivers.set(issueKey, kept);
      },
    },
    practiceRecords: {
      load: async () => practiceData,
      save: async (data) => {
        practiceData = data;
      },
      clear: async () => {
        practiceData = null;
      },
    },
    practiceWorkspace: {
      listProjects: async () => [{ id: "1", key: "SHOP", name: "Online shop" }],
      listSpaces: async () => [{ id: "1", key: "ARCH", name: "Architecture" }],
      createAdrPage: async (_spaceId, title, body) => ({ id: addPage(title, body, false) }),
      labelAdrPage: async (pageId) => {
        pages.set(pageId, { ...findPage(pageId), hasAdrLabel: true });
      },
      createIssue: async (_projectId, summary, description) => {
        const key = addIssue({ summary, description });
        return { id: findIssue(key).id, key };
      },
      deletePage: async (pageId) => {
        pages.delete(pageId);
      },
      deleteIssue: async (issueId) => {
        const issue = [...issues.values()].find((candidate) => candidate.id === issueId);
        issues.delete(issue?.key ?? "");
      },
    },
    getSiteUrl: async () => "https://shop.invalid",
  };

  return {
    ports,
    addIssue,
    addPage,
    readComments: (issueKey) => findIssue(issueKey).comments,
  };
}
