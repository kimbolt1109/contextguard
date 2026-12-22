import type { AdfNode } from "@contextguard/core";

/** Text, or a ready node such as inline code. */
type Inline = string | AdfNode;

export function createDocument(...content: AdfNode[]): AdfNode {
  return { type: "doc", version: 1, content };
}

export function createHeading(text: string): AdfNode {
  return { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] };
}

export function createParagraph(...parts: Inline[]): AdfNode {
  return {
    type: "paragraph",
    content: parts.map((part) => (typeof part === "string" ? { type: "text", text: part } : part)),
  };
}

export function createInlineCode(text: string): AdfNode {
  return { type: "text", text, marks: [{ type: "code" }] };
}

export function createCodeList(...values: string[]): AdfNode {
  return {
    type: "bulletList",
    content: values.map((value) => ({
      type: "listItem",
      content: [createParagraph(createInlineCode(value))],
    })),
  };
}

export function createCodeBlock(text: string, language: string): AdfNode {
  return { type: "codeBlock", attrs: { language }, content: [{ type: "text", text }] };
}
