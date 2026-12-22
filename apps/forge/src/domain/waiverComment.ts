import type { AdfNode, Finding } from "@contextguard/core";

import { createDocument, createInlineCode, createParagraph } from "@/lib/adfBuilder";

/** Every comment the app writes starts with this, so it can tell its own comments apart. */
export const COMMENT_OPENING = "ContextGuard:";

export function describeWaiver(finding: Finding, accountId: string, reason: string): AdfNode {
  return createDocument(
    describeDecision(accountId, `accepted ${finding.id}. ${finding.message}`, finding),
    createParagraph(`Reason: ${reason}`),
  );
}

export function describeWithdrawal(finding: Finding, accountId: string): AdfNode {
  return createDocument(
    describeDecision(accountId, `no longer accepts ${finding.id}. ${finding.message}`, finding),
  );
}

function describeDecision(accountId: string, decision: string, finding: Finding): AdfNode {
  const place = finding.filePath === null ? [] : [" File: ", createInlineCode(finding.filePath)];
  return createParagraph(
    `${COMMENT_OPENING} `,
    { type: "mention", attrs: { id: accountId } },
    ` ${decision}`,
    ...place,
  );
}
