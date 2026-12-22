import { flattenBlocks, readAdfText, readChildren, readNode, type AdfNode } from "./adf";
import { InvalidAdrContractError } from "./errors";

/** One labelled part of an ADR page, such as `Status` or `Forbidden imports`. */
export interface AdrDocumentSection {
  key: string;
  values: string[];
}

export type AdrField =
  | "title"
  | "status"
  | "supersededBy"
  | "pathScopes"
  | "forbiddenImports"
  | "forbiddenCode"
  | "approvedImports"
  | "owner";

/** The labels a page author can use. Case, spaces and punctuation do not matter. */
const FIELD_BY_LABEL: ReadonlyMap<string, AdrField> = new Map([
  ["title", "title"],
  ["status", "status"],
  ["replacedby", "supersededBy"],
  ["supersededby", "supersededBy"],
  ["appliesto", "pathScopes"],
  ["pathscopes", "pathScopes"],
  ["forbiddenimports", "forbiddenImports"],
  ["forbiddenpackages", "forbiddenImports"],
  ["forbiddencode", "forbiddenCode"],
  ["useinstead", "approvedImports"],
  ["approvedimports", "approvedImports"],
  ["requiredpatterns", "approvedImports"],
  ["owner", "owner"],
]);

const LIST_FIELDS: ReadonlySet<AdrField | undefined> = new Set<AdrField>([
  "pathScopes",
  "forbiddenImports",
  "forbiddenCode",
  "approvedImports",
]);

const DOCUMENT_TITLE = "DocumentTitle";
const MARKDOWN_HEADING_PATTERN = /^(#{1,6})\s+(.*)$/u;
const LABEL_PATTERN = /^([A-Za-z][A-Za-z0-9 _-]{0,48}):(.*)$/u;
const TABLE_LABEL_PATTERN = /^[A-Za-z][A-Za-z0-9 _-]{0,48}$/u;
const LIST_MARKER_PATTERN = /^(?:[-*+]|\d+\.)\s+(.*)$/u;
const FENCE_PATTERN = /^(`{3,}|~{3,})(.*)$/u;

export function readFieldValues(
  sections: readonly AdrDocumentSection[],
  field: AdrField,
): string[] {
  return sections
    .filter((section) => fieldOf(section.key) === field)
    .flatMap((section) => section.values);
}

export function readDocumentTitle(sections: readonly AdrDocumentSection[]): string | undefined {
  return sections.find((section) => section.key === DOCUMENT_TITLE)?.values[0];
}

export function extractMarkdownSections(markdown: string): AdrDocumentSection[] {
  const collector = new SectionCollector();
  let fence: string | null = null;

  for (const rawLine of markdown.split(/\r?\n/u)) {
    const line = rawLine.trim();
    const marker = FENCE_PATTERN.exec(line);
    if (fence === null && marker !== null) {
      fence = marker[1] ?? "```";
    } else if (fence !== null) {
      if (closesFence(marker, fence)) {
        fence = null;
      } else if (marker === null && line !== "" && collector.isInField()) {
        collector.addCode(LIST_MARKER_PATTERN.exec(line)?.[1] ?? line);
      }
    } else {
      readMarkdownLine(collector, line);
    }
  }
  return collector.sections();
}

export function extractAdfSections(adf: unknown, meta: { id: string }): AdrDocumentSection[] {
  const root = readNode(adf);
  if (root === null || root.type !== "doc" || !Array.isArray(root.content)) {
    throw new InvalidAdrContractError(
      `ADR "${meta.id.trim()}" could not be parsed: expected a Confluence document`,
    );
  }
  const collector = new SectionCollector();
  for (const block of flattenBlocks(root)) {
    readAdfBlock(collector, block);
  }
  return collector.sections();
}

function readMarkdownLine(collector: SectionCollector, line: string): void {
  if (line === "") {
    return;
  }
  const heading = MARKDOWN_HEADING_PATTERN.exec(line);
  if (heading !== null) {
    collector.openHeading((heading[1] ?? "").length, (heading[2] ?? "").trim());
    return;
  }
  const listItem = LIST_MARKER_PATTERN.exec(line);
  readLine(collector, listItem?.[1] ?? line, listItem !== null);
}

function readAdfBlock(collector: SectionCollector, block: AdfNode): void {
  switch (block.type) {
    case "heading": {
      const level = readNode(block.attrs)?.level;
      collector.openHeading(typeof level === "number" ? level : 2, readAdfText(block).trim());
      return;
    }
    case "paragraph":
      readLines(collector, readAdfText(block), false);
      return;
    case "codeBlock":
      for (const line of readAdfText(block).split(/\r?\n/u)) {
        collector.addCode(line.trim());
      }
      return;
    case "bulletList":
    case "orderedList":
    case "taskList":
    case "decisionList":
      readAdfList(collector, block);
      return;
    case "table":
      readAdfTable(collector, block);
      return;
  }
}

function readAdfList(collector: SectionCollector, list: AdfNode): void {
  for (const item of readChildren(list)) {
    const nested = readChildren(item).filter(isList);
    const own = { ...item, content: readChildren(item).filter((child) => !isList(child)) };
    readLines(collector, readAdfText(own), true);
    for (const child of nested) {
      readAdfList(collector, child);
    }
  }
}

function readAdfTable(collector: SectionCollector, table: AdfNode): void {
  for (const row of readChildren(table).filter((child) => child.type === "tableRow")) {
    const cells = readChildren(row).map(readCellLines);
    const label = cleanLabel((cells[0] ?? []).join(" "));
    const values = cells.slice(1).flat();
    if (cells.length >= 2 && (collector.isEmpty() || TABLE_LABEL_PATTERN.test(label))) {
      collector.open(label, values);
    } else {
      collector.addItems(cells.flat());
    }
  }
}

function readCellLines(cell: AdfNode): string[] {
  return flattenBlocks(cell)
    .flatMap((block) =>
      isList(block) ? readChildren(block).map(readAdfText) : readAdfText(block).split("\n"),
    )
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function readLines(collector: SectionCollector, text: string, isListItem: boolean): void {
  for (const line of text.split(/\r?\n/u)) {
    if (line.trim() !== "") {
      readLine(collector, line.trim(), isListItem);
    }
  }
}

/**
 * `Status: Accepted` starts a section; `node:http` and a web address do not. Neither does
 * "Every backend service:" when it only introduces the list below a heading.
 */
function readLine(collector: SectionCollector, line: string, isListItem: boolean): void {
  const [, label = "", afterColon = ""] = LABEL_PATTERN.exec(line) ?? [];
  const value = afterColon.trim();
  const isField = fieldOf(label) !== undefined;
  const isOtherLabel = label !== "" && !isListItem && (value === "" || /^\s/u.test(afterColon));
  const introducesList = value === "" && collector.awaitsListAfterHeading();
  if (isField || (isOtherLabel && !introducesList)) {
    collector.open(cleanLabel(label), value === "" ? [] : [value]);
  } else if (isListItem) {
    collector.addItems([line]);
  } else {
    collector.addProse(line);
  }
}

function fieldOf(label: string): AdrField | undefined {
  return FIELD_BY_LABEL.get(label.toLowerCase().replace(/[^a-z0-9]/gu, ""));
}

function cleanLabel(label: string): string {
  return label
    .trim()
    .replace(/[:#]+$/u, "")
    .trim();
}

function closesFence(marker: RegExpExecArray | null, fence: string): boolean {
  const run = marker?.[1] ?? "";
  return run[0] === fence[0] && run.length >= fence.length && (marker?.[2] ?? "").trim() === "";
}

function isList(node: AdfNode): boolean {
  return ["bulletList", "orderedList", "taskList", "decisionList"].includes(String(node.type));
}

interface SectionDraft {
  key: string;
  isHeading: boolean;
  entries: { text: string; isProse: boolean }[];
}

class SectionCollector {
  private readonly drafts: SectionDraft[] = [];

  openHeading(level: number, text: string): void {
    const isTitle =
      level === 1 &&
      [undefined, "title"].includes(fieldOf(text)) &&
      !this.drafts.some((draft) => draft.key === DOCUMENT_TITLE);
    if (isTitle) {
      this.open(DOCUMENT_TITLE, text === "" ? [] : [text]);
    } else {
      this.drafts.push({ key: cleanLabel(text), isHeading: true, entries: [] });
    }
  }

  open(key: string, values: readonly string[]): void {
    const entries = values.map((text) => ({ text, isProse: false }));
    this.drafts.push({ key, isHeading: false, entries });
  }

  addItems(values: readonly string[]): void {
    this.current().entries.push(...values.map((text) => ({ text, isProse: false })));
  }

  /** A line of a code block is exact, so it keeps backticks that say so. */
  addCode(line: string): void {
    if (line !== "") {
      this.addItems([line.includes("`") ? line : `\`${line}\``]);
    }
  }

  addProse(text: string): void {
    this.current().entries.push({ text, isProse: true });
  }

  isEmpty(): boolean {
    return this.drafts.every((draft) => draft.key === DOCUMENT_TITLE);
  }

  isInField(): boolean {
    return fieldOf(this.drafts.at(-1)?.key ?? "") !== undefined;
  }

  awaitsListAfterHeading(): boolean {
    const last = this.drafts.at(-1);
    return last?.isHeading === true && last.entries.every((entry) => entry.isProse);
  }

  /** In a field that holds a list, sentences around the bullets explain them. */
  sections(): AdrDocumentSection[] {
    return this.drafts.map(({ key, entries }) => {
      const hasItems = entries.some((entry) => !entry.isProse);
      const kept =
        LIST_FIELDS.has(fieldOf(key)) && hasItems
          ? entries.filter((entry) => !entry.isProse)
          : entries;
      return { key, values: kept.map((entry) => entry.text) };
    });
  }

  private current(): SectionDraft {
    const last = this.drafts.at(-1);
    if (last !== undefined) {
      return last;
    }
    const opening: SectionDraft = { key: "", isHeading: false, entries: [] };
    this.drafts.push(opening);
    return opening;
  }
}
