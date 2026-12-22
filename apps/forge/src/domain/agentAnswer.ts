import {
  getPagePath,
  matchesPathScope,
  type AdrCatalog,
  type AdrContract,
  type AdrReference,
  type DiffCheck,
  type Finding,
  type UnreadableAdr,
  type Verdict,
} from "@contextguard/core";

/** The facts an agent may repeat. It gets no field that would invite it to judge again. */
export interface AgentCheck {
  readonly verdict: Verdict | "CONFLUENCE_NOT_CONNECTED";
  readonly summary: string;
  readonly findings: readonly AgentFinding[];
  readonly decisionsThatApply: readonly string[];
  readonly changesChecked: readonly string[];
  readonly notChecked: readonly string[];
}

export interface AgentFinding {
  readonly id: string;
  readonly severity: Finding["severity"];
  readonly problem: string;
  readonly fix: string;
  readonly decision: string;
  readonly decisionPage: string;
  readonly file?: string;
  readonly lines?: readonly string[];
  readonly acceptedBecause?: string;
}

export interface AgentAdr {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly page: string;
  readonly appliesTo: readonly string[];
  readonly forbiddenImports: readonly string[];
  readonly forbiddenCode: readonly string[];
  readonly useInstead: readonly string[];
  readonly owner?: string;
  readonly replacedBy?: string;
}

export interface AgentAdrList {
  readonly summary: string;
  readonly decisions: readonly AgentAdr[];
  readonly pagesToFix: readonly string[];
}

const NOT_CONNECTED =
  "ContextGuard cannot read Confluence on this site, so it checked nothing. A site admin has to connect the app to Confluence.";

export function describeCheckForAgent(check: DiffCheck, siteUrl?: string): AgentCheck {
  const { report } = check;
  const isIssue = "issueKey" in check;
  return {
    verdict: check.isConfluenceConnected ? report.verdict : "CONFLUENCE_NOT_CONNECTED",
    summary: check.isConfluenceConnected ? report.summary : NOT_CONNECTED,
    findings: report.findings.map((finding) => describeFinding(finding, siteUrl)),
    decisionsThatApply: report.governingAdrs.map(
      (adr) =>
        `${nameAdr(adr)}${isIssue && !adr.isMentioned ? ", not mentioned in the issue" : ""}`,
    ),
    changesChecked: report.changes.map(
      (change) =>
        `${change.title}: ${change.verdict}, ${String(change.checkedFiles)} of ${String(change.changedFiles)} files checked`,
    ),
    notChecked: [
      ...report.unreadableChanges.map((change) => `${change.title}: ${change.reason}`),
      ...report.changes.flatMap((change) =>
        change.uncheckedFiles.map((path) => `${path}: ContextGuard cannot read this language.`),
      ),
      ...check.unreadableAdrs.map(describePageToFix),
    ],
  };
}

/** With a path, only the accepted decisions that govern it. Otherwise a plain text search. */
export function describeAdrsForAgent(
  catalog: AdrCatalog,
  filter: { path?: string | undefined; query?: string | undefined },
  siteUrl?: string,
): AgentAdrList {
  const { path, query } = filter;
  const matches = catalog.adrs.filter(
    (adr) => (path === undefined || governs(adr, path)) && matchesQuery(adr, query),
  );
  return {
    summary: catalog.isConnected ? summarizeMatches(matches.length, path) : NOT_CONNECTED,
    decisions: matches.map((adr) => describeAdr(adr, siteUrl)),
    pagesToFix: catalog.unreadable.map(describePageToFix),
  };
}

function describeFinding(finding: Finding, siteUrl: string | undefined): AgentFinding {
  return {
    id: finding.id,
    severity: finding.severity,
    problem: finding.message,
    fix: finding.fix,
    decision: nameAdr(finding.adr),
    decisionPage: linkToPage(finding.adr.pageId, siteUrl),
    ...(finding.filePath === null
      ? {}
      : {
          file: finding.filePath,
          lines: finding.lines.map((line) =>
            line.number === null ? line.text : `${String(line.number)}: ${line.text}`,
          ),
        }),
    ...(finding.waiver === null ? {} : { acceptedBecause: finding.waiver.reason }),
  };
}

function describeAdr(adr: AdrContract, siteUrl: string | undefined): AgentAdr {
  return {
    id: adr.id,
    title: adr.title,
    status: adr.status,
    page: linkToPage(adr.pageId, siteUrl),
    appliesTo: adr.pathScopes,
    forbiddenImports: adr.forbiddenImports,
    forbiddenCode: adr.forbiddenCode,
    useInstead: adr.approvedImports,
    ...(adr.owner === undefined ? {} : { owner: adr.owner }),
    ...(adr.supersededBy === undefined ? {} : { replacedBy: adr.supersededBy }),
  };
}

function governs(adr: AdrContract, path: string): boolean {
  return adr.status === "Accepted" && adr.pathScopes.some((scope) => matchesPathScope(path, scope));
}

function matchesQuery(adr: AdrContract, query: string | undefined): boolean {
  const words = query?.toLowerCase().split(/\s+/u) ?? [];
  const text = [
    adr.id,
    adr.title,
    adr.owner,
    ...adr.pathScopes,
    ...adr.forbiddenImports,
    ...adr.forbiddenCode,
    ...adr.approvedImports,
  ]
    .join("\n")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

function summarizeMatches(count: number, path: string | undefined): string {
  const found = `${count === 0 ? "No" : String(count)} ${count === 1 ? "decision" : "decisions"}`;
  if (path === undefined) {
    return `${found} found.`;
  }
  return `${found} ${count === 1 ? "applies" : "apply"} to ${path}.`;
}

function describePageToFix(page: UnreadableAdr): string {
  return `Confluence page "${page.title}": ${page.reason}`;
}

function nameAdr({ id, title }: AdrReference): string {
  return `${id} (${title})`;
}

function linkToPage(pageId: string, siteUrl = ""): string {
  return `${siteUrl}${getPagePath(pageId)}`;
}
