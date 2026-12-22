import { readAdfContent, type IssueText } from "@contextguard/core";

import { COMMENT_OPENING } from "@/domain/waiverComment";

export interface IssueDocuments {
  readonly description: unknown;
  readonly comments: readonly unknown[];
  readonly links: readonly string[];
}

/** Every text a change or an ADR can be named in. ContextGuard's own comments do not count. */
export function readIssueTexts({ description, comments, links }: IssueDocuments): IssueText[] {
  return [
    ...readDocument("the description", description),
    ...comments.flatMap((comment) => {
      const texts = readDocument("a comment", comment);
      return texts[0]?.text.startsWith(COMMENT_OPENING) === true ? [] : texts;
    }),
    { place: "the issue's links", text: links.join("\n") },
  ];
}

/** Each code block stands on its own, so a pasted diff never mixes with the words around it. */
function readDocument(place: string, document: unknown): IssueText[] {
  const { text, links, codeBlocks } = readAdfContent(document);
  return [
    { place, text: [text, ...links].join("\n") },
    ...codeBlocks.map((code) => ({ place, text: code })),
  ];
}
