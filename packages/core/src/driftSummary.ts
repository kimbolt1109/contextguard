import type { DriftReport, Finding, GoverningAdr } from "./driftReport";

/** The verdict in one or two sentences, for a panel, a comment or an agent's answer. */
export function describeVerdict(report: Omit<DriftReport, "summary">): string {
  const open = report.findings.filter((finding) => finding.waiver === null);
  const uncheckedCount = report.changes.flatMap((change) => change.uncheckedFiles).length;

  switch (report.verdict) {
    case "BLOCK":
      return describeBlock(open.filter((finding) => finding.severity === "BLOCK"));
    case "WARN": {
      const count = open.length + report.unreadableChanges.length;
      return `${countOf(count, "thing")} to look at before merging.`;
    }
    case "PASS":
      return describePass(report, uncheckedCount);
    case "NOT_COVERED":
      return describeGap(report.governingAdrs, uncheckedCount);
    case "NO_CHANGE":
      return "No pull request or diff is linked to this issue yet.";
  }
}

export function joinWords(words: readonly string[], link: "and" | "or" = "and"): string {
  return words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} ${link} ${words.at(-1) ?? ""}`;
}

function describeBlock(broken: readonly Finding[]): string {
  const adrs = new Map(broken.map((finding) => [finding.adr.id, finding.adr]));
  const [only] = adrs.values();
  return adrs.size === 1 && only !== undefined
    ? `Breaks ${only.id} (${only.title}). Fix it before merging.`
    : `Breaks ${joinWords([...adrs.keys()])}. Fix each finding before merging.`;
}

function describePass(report: Omit<DriftReport, "summary">, uncheckedCount: number): string {
  const acceptedCount = report.findings.length;
  const ids = report.governingAdrs.filter((adr) => adr.hasRules).map((adr) => adr.id);
  const result =
    acceptedCount === 0
      ? `Nothing here breaks ${joinWords(ids, "or")}.`
      : `${countOf(acceptedCount, "finding")} accepted, nothing else open.`;
  return uncheckedCount === 0
    ? result
    : `${result} ${countOf(uncheckedCount, "file")} could not be checked.`;
}

function describeGap(governing: readonly GoverningAdr[], uncheckedCount: number): string {
  if (uncheckedCount > 0) {
    return `ContextGuard cannot read the language of ${countOf(uncheckedCount, "governed file")}, so check by hand.`;
  }
  const ids = governing.map((adr) => adr.id);
  if (ids.length === 0) {
    return "No accepted ADR covers the changed files.";
  }
  return ids.length === 1
    ? `${joinWords(ids)} covers these files but has no rule to check, so read it yourself.`
    : `${joinWords(ids)} cover these files but have no rule to check, so read them yourself.`;
}

export function countOf(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? "" : "s"}`;
}
