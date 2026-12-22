import type { AdrContract } from "./adrParser";
import type { DriftReport } from "./driftReport";

/** What a resolver or an action sends back: the answer, or a reason a person can act on. */
export type Reply<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

/** A page labelled `adr` that ContextGuard cannot enforce, with what to change on it. */
export interface UnreadableAdr {
  readonly pageId: string;
  readonly title: string;
  readonly reason: string;
}

export interface AdrCatalog {
  /** False when the app may not read Confluence, so an empty list proves nothing. */
  readonly isConnected: boolean;
  readonly adrs: readonly AdrContract[];
  readonly unreadable: readonly UnreadableAdr[];
}

export interface DiffCheck {
  readonly report: DriftReport;
  readonly isConfluenceConnected: boolean;
  readonly unreadableAdrs: readonly UnreadableAdr[];
  readonly checkedAtIso: string;
}

export interface IssueCheck extends DiffCheck {
  readonly issueKey: string;
  readonly issueSummary: string;
}

/** What ContextGuard makes of one Confluence page. */
export type PageContract =
  | { readonly kind: "contract"; readonly adr: AdrContract }
  | { readonly kind: "unreadable"; readonly title: string; readonly reason: string }
  | { readonly kind: "unlabelled"; readonly title: string };

/** Example pages and issues the app created, so that it can remove exactly those. */
export interface PracticeData {
  readonly pages: readonly { readonly id: string; readonly title: string }[];
  readonly issues: readonly {
    readonly id: string;
    readonly key: string;
    readonly title: string;
    readonly lesson: string;
  }[];
  readonly isComplete: boolean;
}

export interface PracticeTarget {
  readonly id: string;
  readonly key: string;
  readonly name: string;
}

export interface PracticeTargets {
  readonly projects: readonly PracticeTarget[];
  readonly spaces: readonly PracticeTarget[];
}

/** What each resolver answers, by name. The app and its screens are both checked against it. */
export interface ResolverAnswers {
  readonly checkIssue: IssueCheck;
  readonly waiveFinding: IssueCheck;
  readonly withdrawWaiver: IssueCheck;
  readonly describePage: PageContract;
  readonly listAdrs: AdrCatalog;
  readonly checkDiff: DiffCheck;
  readonly getPracticeData: PracticeData | null;
  readonly listPracticeTargets: PracticeTargets;
  readonly addPracticeData: PracticeData;
  readonly removePracticeData: null;
}
