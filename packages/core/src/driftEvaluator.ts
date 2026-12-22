import { adrNumber, isSameAdr, type AdrContract } from "./adrParser";
import type { ChangedFile, DiffLine } from "./diff";
import type {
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
  Verdict,
} from "./driftReport";
import { describeVerdict, joinWords } from "./driftSummary";
import { matchesPathScope } from "./glob";
import { matchingCodeRules, matchingImportRules, readImports, readabilityOf } from "./imports";

type OpenFinding = Omit<Finding, "waiver">;

interface Inspection {
  readonly change: Change;
  readonly findings: OpenFinding[];
  readonly checked: Set<string>;
  readonly unchecked: Set<string>;
  readonly filesByAdr: Map<AdrContract, Set<string>>;
}

export const RULE_SEVERITY: Readonly<Record<RuleCode, Severity>> = {
  FORBIDDEN_IMPORT: "BLOCK",
  FORBIDDEN_CODE: "BLOCK",
  APPROVED_IMPORT_DROPPED: "WARN",
  SUPERSEDED_ADR: "WARN",
};

const VERDICT_ORDER: readonly Verdict[] = ["BLOCK", "WARN", "PASS", "NOT_COVERED", "NO_CHANGE"];
const MAX_LINES_PER_FINDING = 10;
const MAX_LINE_LENGTH = 200;

/**
 * Checks the changes linked to an issue against every accepted ADR. The same input always
 * gives the same report: no clock, no network and no model takes part.
 */
export function evaluateDrift(request: DriftEvaluationRequest): DriftReport {
  const unreadableChanges = request.unreadableChanges ?? [];
  const accepted = request.adrs.filter((adr) => adr.status === "Accepted");
  const waivers = new Map((request.waivers ?? []).map((waiver) => [waiver.findingKey, waiver]));
  const inspections = request.changes.map((change) => inspectChange(change, accepted));

  const findings = [
    ...inspections.flatMap((inspection) => inspection.findings),
    ...findSupersededCitations(request.issue, request.adrs),
  ]
    .map((finding): Finding => ({ ...finding, waiver: waivers.get(finding.key) ?? null }))
    .sort(compareFindings);

  const changes = inspections.map((inspection) => summarizeChange(inspection, findings));
  const report = {
    verdict: worstVerdict([
      ...changes.map((change) => change.verdict),
      ...findings.filter((finding) => finding.waiver === null).map((finding) => finding.severity),
      ...unreadableChanges.map((): Verdict => "WARN"),
    ]),
    findings,
    changes,
    unreadableChanges,
    governingAdrs: listGoverningAdrs(inspections, request.issue),
  };
  return { ...report, summary: describeVerdict(report) };
}

function inspectChange(change: Change, accepted: readonly AdrContract[]): Inspection {
  const inspection: Inspection = {
    change,
    findings: [],
    checked: new Set(),
    unchecked: new Set(),
    filesByAdr: new Map(),
  };
  for (const file of change.files) {
    const readability = readabilityOf(file.path);
    if (readability === "not-code") {
      continue;
    }
    for (const adr of accepted) {
      if (!adr.pathScopes.some((scope) => matchesPathScope(file.path, scope))) {
        continue;
      }
      const files = inspection.filesByAdr.get(adr) ?? new Set<string>();
      inspection.filesByAdr.set(adr, files.add(file.path));
      if (hasRules(adr)) {
        const hasImportRules = adr.forbiddenImports.length + adr.approvedImports.length > 0;
        const isBlind = readability === "unknown-language" && hasImportRules;
        (isBlind ? inspection.unchecked : inspection.checked).add(file.path);
        inspection.findings.push(...checkFile(change.id, file, adr));
      }
    }
  }
  return inspection;
}

function checkFile(changeId: string, file: ChangedFile, adr: AdrContract): OpenFinding[] {
  const imports = groupByRule(file.addedLines, (text) =>
    matchingImportRules(file.path, text, adr.forbiddenImports),
  );
  const code = groupByRule(file.addedLines, (text) =>
    matchingCodeRules(file.path, text, adr.forbiddenCode),
  );
  const fix = describeFix(adr);

  return [
    ...[...imports].map(([rule, lines]) =>
      createFinding("FORBIDDEN_IMPORT", adr, { changeId, file, matched: rule, lines }, [
        `Imports ${rule}, which ${adr.id} forbids here.`,
        fix,
      ]),
    ),
    ...[...code].map(([rule, lines]) =>
      createFinding("FORBIDDEN_CODE", adr, { changeId, file, matched: rule, lines }, [
        `Uses "${rule}", which ${adr.id} forbids here.`,
        fix,
      ]),
    ),
    ...(imports.size > 0 ? [] : findDroppedImport(changeId, file, adr)),
  ];
}

/**
 * A blocklist cannot name every library, so dropping the approved import while adding
 * another one is worth a look even when the newcomer is not forbidden. When it is forbidden,
 * that finding says it all, so this rule stays quiet.
 */
function findDroppedImport(changeId: string, file: ChangedFile, adr: AdrContract): OpenFinding[] {
  const approvedOn = (lines: readonly DiffLine[]): string[] =>
    lines.flatMap((line) => matchingImportRules(file.path, line.text, adr.approvedImports));
  const [dropped] = approvedOn(file.removedLines);
  if (dropped === undefined || approvedOn(file.addedLines).length > 0) {
    return [];
  }

  const before = new Set(file.removedLines.flatMap((line) => readImports(file.path, line.text)));
  const newcomersOn = (line: DiffLine): string[] =>
    readImports(file.path, line.text).filter((name) => !before.has(name) && !name.startsWith("."));
  const lines = file.addedLines.filter((line) => newcomersOn(line).length > 0);
  if (lines.length === 0) {
    return [];
  }
  const newcomers = joinWords([...new Set(lines.flatMap(newcomersOn))]);
  return [
    createFinding("APPROVED_IMPORT_DROPPED", adr, { changeId, file, matched: dropped, lines }, [
      `Drops ${dropped} and adds ${newcomers}. ${adr.id} asks for ${dropped} here.`,
      `Keep ${dropped}, or record why this file is an exception.`,
    ]),
  ];
}

function findSupersededCitations(
  issue: IssueReference | null,
  adrs: readonly AdrContract[],
): OpenFinding[] {
  const isMentioned = (id: string): boolean =>
    issue !== null && issue.mentionedAdrIds.some((mentioned) => isSameAdr(mentioned, id));

  return adrs
    .filter((adr) => adr.status === "Superseded" && isMentioned(adr.id))
    .flatMap((adr) => {
      const currentId = findCurrentAdr(adr, adrs);
      if (currentId === undefined || isMentioned(currentId)) {
        return [];
      }
      const current = adrs.find((candidate) => isSameAdr(candidate.id, currentId));
      const name = current === undefined ? currentId : `${current.id} (${current.title})`;
      const context = { changeId: null, file: null, matched: adr.id, lines: [] };
      return [
        createFinding("SUPERSEDED_ADR", adr, context, [
          `This issue cites ${adr.id}, which ${currentId} replaced.`,
          `Follow ${name} and name it in the issue.`,
        ]),
      ];
    });
}

/** Follows "Replaced by" to the decision that holds today, even through several pages. */
function findCurrentAdr(start: AdrContract, adrs: readonly AdrContract[]): string | undefined {
  const visited = new Set([adrNumber(start.id)]);
  let next = start.supersededBy;
  while (next !== undefined && !visited.has(adrNumber(next))) {
    const id = next;
    const page = adrs.find((candidate) => isSameAdr(candidate.id, id));
    if (page?.supersededBy === undefined) {
      return page?.id ?? id;
    }
    visited.add(adrNumber(id));
    next = page.supersededBy;
  }
  return undefined;
}

function createFinding(
  rule: RuleCode,
  adr: AdrContract,
  context: {
    changeId: string | null;
    file: ChangedFile | null;
    matched: string;
    lines: readonly DiffLine[];
  },
  [message, fix]: readonly [string, string],
): OpenFinding {
  const filePath = context.file?.path ?? null;
  const key = [adrNumber(adr.id), rule, context.matched, filePath ?? ""].join("|");
  return {
    id: shortId(key),
    key,
    rule,
    severity: RULE_SEVERITY[rule],
    adr: referTo(adr),
    changeId: context.changeId,
    filePath,
    lines: context.lines.slice(0, MAX_LINES_PER_FINDING).map((line) => ({
      number: line.number,
      text: line.text.trim().slice(0, MAX_LINE_LENGTH),
    })),
    lineCount: context.lines.length,
    message,
    fix,
  };
}

function summarizeChange(inspection: Inspection, findings: readonly Finding[]): ChangeResult {
  const { change, checked, unchecked } = inspection;
  const open = findings.filter(
    (finding) => finding.changeId === change.id && finding.waiver === null,
  );
  return {
    id: change.id,
    title: change.title,
    ...(change.url === undefined ? {} : { url: change.url }),
    verdict: worstVerdict([
      ...open.map((finding) => finding.severity),
      checked.size > 0 ? "PASS" : "NOT_COVERED",
    ]),
    changedFiles: change.files.length,
    checkedFiles: checked.size,
    uncheckedFiles: [...unchecked].sort(),
  };
}

function listGoverningAdrs(
  inspections: readonly Inspection[],
  issue: IssueReference | null,
): GoverningAdr[] {
  const filesByAdr = new Map<AdrContract, Set<string>>();
  for (const [adr, files] of inspections.flatMap((inspection) => [...inspection.filesByAdr])) {
    filesByAdr.set(adr, new Set([...(filesByAdr.get(adr) ?? []), ...files]));
  }
  return [...filesByAdr]
    .map(([adr, files]) => ({
      ...referTo(adr),
      files: files.size,
      hasRules: hasRules(adr),
      isMentioned: issue?.mentionedAdrIds.some((id) => isSameAdr(id, adr.id)) ?? false,
    }))
    .sort((left, right) => compareAdrIds(left.id, right.id));
}

function groupByRule(
  lines: readonly DiffLine[],
  match: (text: string) => string[],
): Map<string, DiffLine[]> {
  const groups = new Map<string, DiffLine[]>();
  for (const line of lines) {
    for (const rule of match(line.text)) {
      groups.set(rule, [...(groups.get(rule) ?? []), line]);
    }
  }
  return groups;
}

function describeFix(adr: AdrContract): string {
  return adr.approvedImports.length > 0
    ? `Use ${joinWords(adr.approvedImports)} instead.`
    : `Remove it, or ask ${adr.owner ?? "the owner"} to change ${adr.id}.`;
}

function hasRules(adr: AdrContract): boolean {
  return adr.forbiddenImports.length + adr.forbiddenCode.length + adr.approvedImports.length > 0;
}

function referTo({ id, title, pageId, version }: AdrContract): AdrReference {
  return { id, title, pageId, version };
}

function worstVerdict(verdicts: readonly Verdict[]): Verdict {
  return VERDICT_ORDER.find((verdict) => verdicts.includes(verdict)) ?? "NO_CHANGE";
}

function compareFindings(left: Finding, right: Finding): number {
  return (
    left.severity.localeCompare(right.severity) ||
    compareAdrIds(left.adr.id, right.adr.id) ||
    (left.filePath ?? "").localeCompare(right.filePath ?? "") ||
    left.key.localeCompare(right.key) ||
    (left.changeId ?? "").localeCompare(right.changeId ?? "")
  );
}

function compareAdrIds(left: string, right: string): number {
  return Number(adrNumber(left)) - Number(adrNumber(right));
}

function shortId(key: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193);
  }
  return `F-${(hash >>> 0).toString(36).toUpperCase().padStart(7, "0")}`;
}
