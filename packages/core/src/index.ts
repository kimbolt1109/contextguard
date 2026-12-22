export {
  AppError,
  InvalidAdrContractError,
  InvalidInputError,
  NotFoundError,
  SourceUnavailableError,
} from "./errors";

export type { AdfContent, AdfNode } from "./adf";
export { readAdfContent, readNode } from "./adf";

export type { AdrContract, AdrDocumentMeta, AdrDocumentSource, AdrStatus } from "./adrParser";
export { findAdrIds, isSameAdr, parseAdrDocument, readAdrId } from "./adrParser";

export type { ChangeSource, IssueText, PullRequestRef } from "./changeSources";
export { findChangeSources } from "./changeSources";

export type { ChangedFile, ChangeKind, DiffLine } from "./diff";
export { looksLikeDiff, parseUnifiedDiff } from "./diff";

export type {
  AdrReference,
  Change,
  ChangeResult,
  DriftEvaluationRequest,
  DriftReport,
  Finding,
  GoverningAdr,
  IssueReference,
  RuleCode,
  Severity,
  UnreadableChange,
  Verdict,
  Waiver,
} from "./driftReport";
export { evaluateDrift } from "./driftEvaluator";
export { countOf, joinWords } from "./driftSummary";

export { matchesPathScope } from "./glob";
export { getIssuePath, getPagePath } from "./links";

export type {
  AdrPage,
  AdrPagesPort,
  IssuePermission,
  JiraIssue,
  JiraIssuesPort,
  PullRequestDiffPort,
  WaiverStorePort,
} from "./ports";

export type {
  AdrCatalog,
  DiffCheck,
  IssueCheck,
  PageContract,
  PracticeData,
  PracticeTarget,
  PracticeTargets,
  Reply,
  ResolverAnswers,
  UnreadableAdr,
} from "./views";
