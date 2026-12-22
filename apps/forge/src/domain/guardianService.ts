import {
  AppError,
  evaluateDrift,
  findAdrIds,
  findChangeSources,
  InvalidInputError,
  looksLikeDiff,
  NotFoundError,
  parseUnifiedDiff,
  type AdrCatalog,
  type AdrPagesPort,
  type Change,
  type ChangeSource,
  type DiffCheck,
  type Finding,
  type IssueCheck,
  type JiraIssue,
  type JiraIssuesPort,
  type PageContract,
  type PullRequestDiffPort,
  type UnreadableChange,
  type Waiver,
  type WaiverStorePort,
} from "@contextguard/core";

import { buildCatalog, DISCONNECTED_CATALOG } from "@/domain/adrCatalog";
import type { PracticeRecordPort } from "@/domain/practiceData";
import { describeWaiver, describeWithdrawal } from "@/domain/waiverComment";

export interface Clock {
  nowIso(): string;
}

export interface GuardianServiceDeps {
  readonly issues: JiraIssuesPort;
  readonly adrPages: AdrPagesPort;
  readonly pullRequests: PullRequestDiffPort;
  readonly waivers: WaiverStorePort;
  readonly practiceRecords: Pick<PracticeRecordPort, "load">;
  readonly clock: Clock;
}

export interface FindingChoice {
  readonly issueKey: string;
  readonly findingId: string;
  readonly accountId: string;
}

export interface GuardianService {
  /** For callers whose issue key comes from Jira itself, so the user is known to see it. */
  checkIssue(issueKey: string): Promise<IssueCheck>;
  /** For callers that name the issue themselves, such as an agent. */
  checkIssueAs(accountId: string, issueKey: string): Promise<IssueCheck>;
  checkDiff(diff: string): Promise<DiffCheck>;
  listAdrs(): Promise<AdrCatalog>;
  describePage(pageId: string): Promise<PageContract>;
  waiveFinding(choice: FindingChoice & { reason: string }): Promise<IssueCheck>;
  withdrawWaiver(choice: FindingChoice): Promise<IssueCheck>;
}

interface Evidence {
  readonly issue: JiraIssue;
  readonly catalog: AdrCatalog;
  readonly changes: readonly Change[];
  readonly unreadableChanges: readonly UnreadableChange[];
}

const MAX_CHANGES = 10;
const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;
const CONFLUENCE_PAGE_LINK = /\/pages\/(?:viewpage\.action\?pageId=)?(\d+)/gu;

export function createGuardianService(deps: GuardianServiceDeps): GuardianService {
  const loadCatalog = async (knownPageIds: readonly string[] = []): Promise<AdrCatalog> => {
    const practice = await deps.practiceRecords.load();
    const practicePageIds = practice?.pages.map((page) => page.id) ?? [];
    const pages = await deps.adrPages.listAdrPages([...practicePageIds, ...knownPageIds]);
    return pages === null ? DISCONNECTED_CATALOG : buildCatalog(pages);
  };

  const gatherEvidence = async (issueKey: string): Promise<Evidence> => {
    const [issue, catalog] = await Promise.all([deps.issues.getIssue(issueKey), loadCatalog()]);
    const sources = findChangeSources(issue.texts);
    const loaded = await Promise.all(
      sources.slice(0, MAX_CHANGES).map((source) => loadChange(deps.pullRequests, source)),
    );
    const beyondLimit = sources
      .slice(MAX_CHANGES)
      .map((source) =>
        describeUnreadable(
          source,
          `ContextGuard checks ${String(MAX_CHANGES)} changes per issue, and this one comes after them.`,
        ),
      );
    return {
      issue,
      catalog,
      changes: loaded.flatMap((result) => ("files" in result ? [result] : [])),
      unreadableChanges: [
        ...loaded.flatMap((result) => ("files" in result ? [] : [result])),
        ...beyondLimit,
      ],
    };
  };

  const buildCheck = (evidence: Evidence, waivers: readonly Waiver[]): IssueCheck => {
    const { issue, catalog, changes, unreadableChanges } = evidence;
    return {
      issueKey: issue.key,
      issueSummary: issue.summary,
      report: evaluateDrift({
        issue: { key: issue.key, mentionedAdrIds: findMentionedAdrs(issue, catalog) },
        changes,
        unreadableChanges,
        adrs: catalog.adrs,
        waivers,
      }),
      isConfluenceConnected: catalog.isConnected,
      unreadableAdrs: catalog.unreadable,
      checkedAtIso: deps.clock.nowIso(),
    };
  };

  const checkIssue = async (issueKey: string): Promise<IssueCheck> => {
    const [evidence, waivers] = await Promise.all([
      gatherEvidence(issueKey),
      deps.waivers.listWaivers(issueKey),
    ]);
    return buildCheck(evidence, waivers);
  };

  /** Loads what a waiver decision rests on, once it is clear this person may comment here. */
  const openDecision = async ({ issueKey, findingId, accountId }: FindingChoice) => {
    if (!(await deps.issues.hasPermission(issueKey, accountId, "ADD_COMMENTS"))) {
      throw new NotFoundError(`You need permission to comment on ${issueKey} to do that.`);
    }
    const [evidence, waivers] = await Promise.all([
      gatherEvidence(issueKey),
      deps.waivers.listWaivers(issueKey),
    ]);
    const finding = findFinding(buildCheck(evidence, waivers), findingId);
    return { evidence, waivers, finding };
  };

  return {
    checkIssue,

    checkIssueAs: async (accountId, issueKey) => {
      if (!(await deps.issues.hasPermission(issueKey, accountId, "BROWSE_PROJECTS"))) {
        throw new NotFoundError(`${issueKey} does not exist, or you may not see it.`);
      }
      return checkIssue(issueKey);
    },

    checkDiff: async (diff) => {
      const files = parseUnifiedDiff(diff);
      if (!files.some((file) => file.addedLines.length + file.removedLines.length > 0)) {
        throw new InvalidInputError(
          "That is not a diff ContextGuard can read. Paste the output of git diff.",
        );
      }
      const catalog = await loadCatalog();
      return {
        report: evaluateDrift({
          issue: null,
          changes: [{ id: "diff", title: "This diff", files }],
          adrs: catalog.adrs,
        }),
        isConfluenceConnected: catalog.isConnected,
        unreadableAdrs: catalog.unreadable,
        checkedAtIso: deps.clock.nowIso(),
      };
    },

    listAdrs: () => loadCatalog(),

    describePage: async (pageId) => {
      const { page, hasAdrLabel } = await deps.adrPages.getPage(pageId);
      if (!hasAdrLabel) {
        return { kind: "unlabelled", title: page.title };
      }
      const catalog = await loadCatalog([pageId]);
      const adr = catalog.adrs.find((candidate) => candidate.pageId === pageId);
      const problem = catalog.unreadable.find((candidate) => candidate.pageId === pageId);
      return adr === undefined
        ? {
            kind: "unreadable",
            title: page.title,
            reason: problem?.reason ?? "ContextGuard could not find this page among the ADRs.",
          }
        : { kind: "contract", adr };
    },

    waiveFinding: async (choice) => {
      const reason = readReason(choice.reason);
      const { evidence, waivers, finding } = await openDecision(choice);
      if (finding.waiver !== null) {
        throw new InvalidInputError(`${finding.id} is accepted already.`);
      }
      const waiver: Waiver = {
        findingKey: finding.key,
        reason,
        createdAtIso: deps.clock.nowIso(),
      };
      await deps.issues.addComment(
        choice.issueKey,
        describeWaiver(finding, choice.accountId, reason),
      );
      await deps.waivers.saveWaiver(choice.issueKey, waiver);
      return buildCheck(evidence, [...waivers, waiver]);
    },

    withdrawWaiver: async (choice) => {
      const { evidence, waivers, finding } = await openDecision(choice);
      if (finding.waiver === null) {
        throw new InvalidInputError(`${finding.id} is not accepted, so there is nothing to undo.`);
      }
      await deps.issues.addComment(choice.issueKey, describeWithdrawal(finding, choice.accountId));
      await deps.waivers.removeWaiver(choice.issueKey, finding.key);
      return buildCheck(
        evidence,
        waivers.filter((waiver) => waiver.findingKey !== finding.key),
      );
    },
  };
}

async function loadChange(
  pullRequests: PullRequestDiffPort,
  source: ChangeSource,
): Promise<Change | UnreadableChange> {
  if (source.kind === "pasted-diff") {
    return { id: source.id, title: source.title, files: parseUnifiedDiff(source.diff) };
  }
  try {
    const files = parseUnifiedDiff(await pullRequests.loadDiff(source.pullRequest));
    return files.length === 0
      ? describeUnreadable(source, "Its diff is empty.")
      : { id: source.id, title: source.title, url: source.url, files };
  } catch (error) {
    if (!(error instanceof AppError)) {
      throw error;
    }
    return describeUnreadable(source, error.message);
  }
}

function describeUnreadable(source: ChangeSource, reason: string): UnreadableChange {
  return {
    id: source.id,
    title: source.title,
    ...(source.kind === "pull-request" ? { url: source.url } : {}),
    reason,
  };
}

/** An issue mentions an ADR by its number, or by a link to its page. Code does not count. */
function findMentionedAdrs(issue: JiraIssue, catalog: AdrCatalog): string[] {
  const texts = issue.texts.map(({ text }) => text).filter((text) => !looksLikeDiff(text));
  const words = [issue.summary, ...texts].join("\n");
  const linkedPageIds = new Set(
    [...words.matchAll(CONFLUENCE_PAGE_LINK)].map((match) => match[1] ?? ""),
  );
  const linkedAdrs = catalog.adrs.filter((adr) => linkedPageIds.has(adr.pageId));
  return [...new Set([...findAdrIds(words), ...linkedAdrs.map((adr) => adr.id)])];
}

function findFinding(check: IssueCheck, findingId: string): Finding {
  const id = findingId.trim().toUpperCase();
  const finding = check.report.findings.find((candidate) => candidate.id === id);
  if (finding === undefined) {
    throw new NotFoundError(
      `${check.issueKey} has no finding ${id}. Check it again, because the issue may have changed.`,
    );
  }
  return finding;
}

function readReason(value: string): string {
  const reason = value.trim().replace(/\s+/gu, " ");
  if (reason.length < MIN_REASON_LENGTH) {
    throw new InvalidInputError("Say why this is fine, so the next person understands it.");
  }
  if (reason.length > MAX_REASON_LENGTH) {
    throw new InvalidInputError(`Keep the reason under ${String(MAX_REASON_LENGTH)} characters.`);
  }
  return reason;
}
