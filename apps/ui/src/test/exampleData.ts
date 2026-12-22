import {
  evaluateDrift,
  parseUnifiedDiff,
  type AdrContract,
  type DriftEvaluationRequest,
  type IssueCheck,
} from "@contextguard/core";

export const HTTP_ADR: AdrContract = {
  id: "ADR-12",
  title: "One HTTP client",
  status: "Accepted",
  pathScopes: ["services/**"],
  forbiddenImports: ["axios", "got"],
  forbiddenCode: [],
  approvedImports: ["@acme/http"],
  owner: "Platform team",
  pageId: "12",
  version: 3,
};

export const AXIOS_DIFF = [
  "diff --git a/services/pay.ts b/services/pay.ts",
  "--- a/services/pay.ts",
  "+++ b/services/pay.ts",
  "@@ -6,0 +7,1 @@",
  '+import axios from "axios";',
].join("\n");

/** What the app answers for SHOP-5, an issue whose diff adds axios to a service. */
export function createIssueCheck(
  request: Partial<DriftEvaluationRequest> = {},
  answer: Partial<IssueCheck> = {},
): IssueCheck {
  return {
    issueKey: "SHOP-5",
    issueSummary: "Retry payments",
    report: evaluateDrift({
      issue: { key: "SHOP-5", mentionedAdrIds: [] },
      changes: [
        { id: "diff", title: "Diff in the description", files: parseUnifiedDiff(AXIOS_DIFF) },
      ],
      adrs: [HTTP_ADR],
      ...request,
    }),
    isConfluenceConnected: true,
    unreadableAdrs: [],
    checkedAtIso: "2026-12-22T09:00:00.000Z",
    ...answer,
  };
}
