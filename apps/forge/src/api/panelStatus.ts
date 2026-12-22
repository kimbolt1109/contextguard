import type { IssueCheck, Reply, Verdict } from "@contextguard/core";

interface StatusLabel {
  readonly label: string;
  readonly type: "default" | "moved" | "removed" | "success";
}

/** The label Jira shows next to the panel's title while the panel is closed. */
export interface PanelStatus {
  readonly status: { readonly type: "lozenge"; readonly value: StatusLabel };
}

const LABEL_BY_VERDICT: Readonly<Record<Verdict, StatusLabel>> = {
  BLOCK: { label: "Blocked", type: "removed" },
  WARN: { label: "Review", type: "moved" },
  PASS: { label: "No conflicts", type: "success" },
  NOT_COVERED: { label: "No ADR applies", type: "default" },
  NO_CHANGE: { label: "No change linked", type: "default" },
};
const NOT_CHECKED: StatusLabel = { label: "Not checked", type: "default" };

export function describePanelStatus(reply: Reply<IssueCheck>): PanelStatus {
  const value =
    reply.ok && reply.data.isConfluenceConnected
      ? LABEL_BY_VERDICT[reply.data.report.verdict]
      : NOT_CHECKED;
  return { status: { type: "lozenge", value } };
}
