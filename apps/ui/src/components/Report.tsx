import {
  countOf,
  getPagePath,
  type DiffCheck,
  type DriftReport,
  type Finding,
  type Verdict,
} from "@contextguard/core";
import type { ReactNode } from "react";

import { AdrLink, AppLink } from "./Adr";

type Tone = "block" | "warn" | "pass" | "idle";

const VERDICTS: Readonly<Record<Verdict, { readonly label: string; readonly tone: Tone }>> = {
  BLOCK: { label: "Blocked", tone: "block" },
  WARN: { label: "Review", tone: "warn" },
  PASS: { label: "No conflicts", tone: "pass" },
  NOT_COVERED: { label: "No ADR applies", tone: "idle" },
  NO_CHANGE: { label: "No change linked", tone: "idle" },
};

const ICON_PATHS: Readonly<Record<Tone, string>> = {
  block: "M5.2 1.5h5.6l3.7 3.7v5.6l-3.7 3.7H5.2l-3.7-3.7V5.2zM4.8 8h6.4",
  warn: "M8 1.9 14.8 13.8H1.2zM8 6.2v3.6M8 11.6v.4",
  pass: "M8 1.4 2.8 3.5v4.1c0 3.3 2.2 5.9 5.2 7 3-1.1 5.2-3.7 5.2-7V3.5zM5.6 8l1.8 1.8 3.1-3.3",
  idle: "M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8M5 8h6",
};

interface ReportProps {
  readonly check: DiffCheck;
  /** What a person can do about a finding, such as accepting it. */
  readonly renderChoice?: (finding: Finding) => ReactNode;
}

export function Report({ check, renderChoice }: ReportProps) {
  if (!check.isConfluenceConnected) {
    return <ConfluenceNotConnected />;
  }
  const { report } = check;
  const { label, tone } = VERDICTS[report.verdict];
  return (
    <div className="report">
      <Banner label={label} tone={tone}>
        {report.summary}
      </Banner>
      {report.verdict === "NO_CHANGE" && (
        <p>
          Link a public pull request from GitHub or Bitbucket, or paste a diff in a code block. Both
          work in the description and in a comment.
        </p>
      )}
      {report.findings.length > 0 && (
        <ul className="findings">
          {[...report.findings].sort(compareByAccepted).map((finding) => (
            <FindingItem key={finding.key} finding={finding}>
              {renderChoice?.(finding)}
            </FindingItem>
          ))}
        </ul>
      )}
      <NotChecked check={check} />
      {report.changes.length > 0 && <Scope report={report} isIssue={"issueKey" in check} />}
    </div>
  );
}

export function ConfluenceNotConnected() {
  return (
    <Banner label="Confluence is not connected" tone="warn">
      ContextGuard reads your decisions from Confluence, so nothing was checked. A site admin can
      connect the two in Atlassian Administration: open Connected apps, choose ContextGuard, and add
      Confluence.
    </Banner>
  );
}

function Banner({
  label,
  tone,
  children,
}: {
  readonly label: string;
  readonly tone: Tone;
  readonly children: ReactNode;
}) {
  return (
    <div className={`verdict verdict--${tone}`} role="status">
      <svg className="verdict__icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d={ICON_PATHS[tone]} />
      </svg>
      <div>
        <h2 className="verdict__label">{label}</h2>
        <p>{children}</p>
      </div>
    </div>
  );
}

function FindingItem({
  finding,
  children,
}: {
  readonly finding: Finding;
  readonly children: ReactNode;
}) {
  const { adr, filePath, lines, lineCount, message, fix, severity, waiver } = finding;
  const tone = waiver !== null ? "accepted" : severity === "BLOCK" ? "block" : "warn";
  return (
    <li className={`finding finding--${tone}`}>
      <h3 className="finding__message">{message}</h3>
      {filePath !== null && (
        <p className="finding__path">
          <code>{filePath}</code>
        </p>
      )}
      <div className="evidence">
        {lines.map((line, index) => (
          <div className="evidence__line" key={`${String(line.number)}-${String(index)}`}>
            <span className="evidence__number">{line.number}</span>
            <code>{line.text}</code>
          </div>
        ))}
        {lineCount > lines.length && (
          <p className="evidence__more">and {lineCount - lines.length} more like this</p>
        )}
        <p className="evidence__fix">{fix}</p>
      </div>
      <p>
        <AdrLink adr={adr} />
      </p>
      {children}
    </li>
  );
}

function NotChecked({ check: { report, unreadableAdrs } }: { readonly check: DiffCheck }) {
  const files = report.changes.flatMap((change) => change.uncheckedFiles);
  if (report.unreadableChanges.length + files.length + unreadableAdrs.length === 0) {
    return null;
  }
  return (
    <section className="not-checked">
      <h3>Not checked</h3>
      <ul>
        {report.unreadableChanges.map(({ id, title, url, reason }) => (
          <li key={id}>
            {url === undefined ? title : <AppLink to={url}>{title}</AppLink>}: {reason}
          </li>
        ))}
        {files.map((file) => (
          <li key={file}>
            <code>{file}</code>: ContextGuard cannot read this language.
          </li>
        ))}
        {unreadableAdrs.map(({ pageId, title, reason }) => (
          <li key={pageId}>
            The page <AppLink to={getPagePath(pageId)}>{title}</AppLink>: {reason}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Scope({ report, isIssue }: { readonly report: DriftReport; readonly isIssue: boolean }) {
  const { changes, governingAdrs } = report;
  return (
    <details className="scope">
      <summary>
        Checked {countOf(changes.length, "change")} against{" "}
        {countOf(governingAdrs.length, "decision")}
      </summary>
      <ul>
        {changes.map(({ id, title, url, changedFiles, checkedFiles }) => (
          <li key={id}>
            {url === undefined ? title : <AppLink to={url}>{title}</AppLink>}: checked{" "}
            {checkedFiles} of {countOf(changedFiles, "file")}
          </li>
        ))}
        {governingAdrs.map((adr) => (
          <li key={adr.id}>
            <AdrLink adr={adr} />
            {isIssue && !adr.isMentioned && ", which this issue does not mention"}
          </li>
        ))}
      </ul>
    </details>
  );
}

function compareByAccepted(left: Finding, right: Finding): number {
  return Number(left.waiver !== null) - Number(right.waiver !== null);
}
