import type { AdrContract } from "./adrParser";
import type { ChangedFile, DiffLine } from "./diff";

export type RuleCode =
  "FORBIDDEN_IMPORT" | "FORBIDDEN_CODE" | "APPROVED_IMPORT_DROPPED" | "SUPERSEDED_ADR";
export type Severity = "BLOCK" | "WARN";
/** `NOT_COVERED` and `NO_CHANGE` say that nothing was checked, so neither reads as a pass. */
export type Verdict = "BLOCK" | "WARN" | "PASS" | "NOT_COVERED" | "NO_CHANGE";

export interface IssueReference {
  readonly key: string;
  readonly mentionedAdrIds: readonly string[];
}

export interface Change {
  readonly id: string;
  readonly title: string;
  readonly url?: string;
  readonly files: readonly ChangedFile[];
}

/** A linked change whose diff could not be loaded. It can never count as a pass. */
export interface UnreadableChange {
  readonly id: string;
  readonly title: string;
  readonly url?: string;
  readonly reason: string;
}

/** The decision to accept one finding on one issue. Who made it is in the comment on that issue. */
export interface Waiver {
  readonly findingKey: string;
  readonly reason: string;
  readonly createdAtIso: string;
}

export interface AdrReference {
  readonly id: string;
  readonly title: string;
  readonly pageId: string;
  readonly version: number;
}

export interface Finding {
  /** Short stable id a person or an agent can type. */
  readonly id: string;
  /** The same ADR, rule and file give the same key, whichever change they come from. */
  readonly key: string;
  readonly rule: RuleCode;
  readonly severity: Severity;
  readonly adr: AdrReference;
  readonly changeId: string | null;
  readonly filePath: string | null;
  readonly lines: readonly DiffLine[];
  readonly lineCount: number;
  readonly message: string;
  readonly fix: string;
  readonly waiver: Waiver | null;
}

export interface ChangeResult {
  readonly id: string;
  readonly title: string;
  readonly url?: string;
  readonly verdict: Verdict;
  readonly changedFiles: number;
  readonly checkedFiles: number;
  /** Governed files in a language whose imports ContextGuard cannot read. */
  readonly uncheckedFiles: readonly string[];
}

export interface GoverningAdr extends AdrReference {
  readonly files: number;
  readonly hasRules: boolean;
  readonly isMentioned: boolean;
}

export interface DriftReport {
  readonly verdict: Verdict;
  readonly summary: string;
  readonly findings: readonly Finding[];
  readonly changes: readonly ChangeResult[];
  readonly unreadableChanges: readonly UnreadableChange[];
  readonly governingAdrs: readonly GoverningAdr[];
}

export interface DriftEvaluationRequest {
  readonly issue: IssueReference | null;
  readonly changes: readonly Change[];
  readonly unreadableChanges?: readonly UnreadableChange[];
  readonly adrs: readonly AdrContract[];
  readonly waivers?: readonly Waiver[];
}
