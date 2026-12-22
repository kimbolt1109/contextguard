import type { AdfNode } from "@contextguard/core";

import {
  createCodeBlock,
  createCodeList,
  createDocument,
  createHeading,
  createParagraph,
} from "@/lib/adfBuilder";

interface PracticePage {
  readonly title: string;
  readonly body: AdfNode;
}

interface PracticeIssue {
  readonly title: string;
  /** What this issue shows, for the list on the ContextGuard page. */
  readonly lesson: string;
  readonly description: AdfNode;
}

/** Written the way a team would write them, so they double as examples of a readable ADR. */
export const PRACTICE_PAGES: readonly PracticePage[] = [
  {
    title: "ADR-901: One HTTP client for every service [Practice]",
    body: createDocument(
      createHeading("Status"),
      createParagraph("Accepted"),
      createHeading("Context"),
      createParagraph(
        "Each service had its own HTTP client, with its own timeouts and retries. When a supplier slowed down, some services waited forever.",
      ),
      createHeading("Decision"),
      createParagraph(
        "Services call other systems through our shared client. It sets timeouts, retries and tracing in one place.",
      ),
      createHeading("Applies to"),
      createCodeList("services/**"),
      createHeading("Forbidden imports"),
      createCodeList("axios", "node-fetch", "got"),
      createHeading("Use instead"),
      createCodeList("@acme/http-client"),
      createHeading("Owner"),
      createParagraph("Platform team"),
    ),
  },
  {
    title: "ADR-902: Money is whole cents [Practice]",
    body: createDocument(
      createHeading("Status"),
      createParagraph("Accepted"),
      createHeading("Context"),
      createParagraph("Rounding prices as decimals left some invoices one cent off."),
      createHeading("Decision"),
      createParagraph(
        "Amounts stay whole cents until they are shown on a screen. One library does the conversion.",
      ),
      createHeading("Applies to"),
      createCodeList("services/billing/**", "services/checkout/**"),
      createHeading("Forbidden code"),
      createCodeList("parseFloat(", "toFixed("),
      createHeading("Use instead"),
      createCodeList("@acme/money"),
      createHeading("Owner"),
      createParagraph("Billing team"),
    ),
  },
  {
    title: "ADR-903: Moment for dates [Practice]",
    body: createDocument(
      createHeading("Status"),
      createParagraph("Superseded by ADR-904"),
      createHeading("Decision"),
      createParagraph("Use Moment wherever we format a date."),
    ),
  },
  {
    title: "ADR-904: date-fns for dates [Practice]",
    body: createDocument(
      createHeading("Status"),
      createParagraph("Accepted"),
      createHeading("Context"),
      createParagraph("Moment is large, and its makers advise against it for new projects."),
      createHeading("Decision"),
      createParagraph("Format dates with date-fns, and import only the functions you use."),
      createHeading("Applies to"),
      createCodeList("services/**", "web/**"),
      createHeading("Forbidden imports"),
      createCodeList("moment"),
      createHeading("Use instead"),
      createCodeList("date-fns"),
      createHeading("Owner"),
      createParagraph("Web team"),
    ),
  },
];

export const PRACTICE_ISSUES: readonly PracticeIssue[] = [
  {
    title: "Retry failed card payments [Practice]",
    lesson: "The change breaks two decisions, and the issue mentions neither.",
    description: createDocument(
      createParagraph(
        "Card payments sometimes fail on the first try. Retry them twice before showing an error.",
      ),
      createParagraph("The planned change:"),
      createDiff("services/checkout/paymentClient.ts", 1, [
        '-import { createClient } from "@acme/http-client";',
        '+import axios from "axios";',
        '+import axiosRetry from "axios-retry";',
        ' import { PAYMENTS_URL } from "./settings";',
        " ",
        "-const client = createClient({ baseUrl: PAYMENTS_URL });",
        "+const client = axios.create({ baseURL: PAYMENTS_URL });",
        "+axiosRetry(client, { retries: 2 });",
        " ",
        " export async function chargeCard(orderId: string, cents: number) {",
        '-  return client.post("/charges", { orderId, cents });',
        "+  const amount = (cents / 100).toFixed(2);",
        '+  return client.post("/charges", { orderId, amount });',
        " }",
      ]),
    ),
  },
  {
    title: "Show delivery dates on the order page [Practice]",
    lesson: "It cites a decision that was replaced, so you hear about it before any code exists.",
    description: createDocument(
      createParagraph("Customers want to see when an order arrives, next to its status."),
      createParagraph("Format the dates as decided in ADR-903."),
    ),
  },
  {
    title: "Search uses the shared HTTP client [Practice]",
    lesson: "It follows its decisions. The word axios in a comment does not count against it.",
    description: createDocument(
      createParagraph("Search is the last service with its own HTTP client. See ADR-901."),
      createDiff("services/search/client.ts", 1, [
        '-import axios from "axios";',
        "+// Replaces axios, which never timed out here.",
        '+import { createClient } from "@acme/http-client";',
        ' import { SEARCH_URL } from "./settings";',
        " ",
        "-export const client = axios.create({ baseURL: SEARCH_URL });",
        "+export const client = createClient({ baseUrl: SEARCH_URL });",
      ]),
    ),
  },
];

function createDiff(path: string, startLine: number, lines: readonly string[]): AdfNode {
  const countWithout = (marker: string): string =>
    String(lines.filter((line) => !line.startsWith(marker)).length);
  const start = String(startLine);
  const text = [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -${start},${countWithout("+")} +${start},${countWithout("-")} @@`,
    ...lines,
  ].join("\n");
  return createCodeBlock(text, "diff");
}
