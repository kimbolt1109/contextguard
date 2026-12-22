import {
  extractAdfSections,
  extractMarkdownSections,
  readDocumentTitle,
  readFieldValues,
  type AdrDocumentSection,
  type AdrField,
} from "./adrDocument";
import { InvalidAdrContractError } from "./errors";

export type AdrStatus = "Proposed" | "Accepted" | "Rejected" | "Deprecated" | "Superseded";

/** The part of an ADR page a machine can check. Only `Accepted` contracts are enforced. */
export interface AdrContract {
  id: string;
  title: string;
  status: AdrStatus;
  supersededBy?: string;
  pathScopes: string[];
  forbiddenImports: string[];
  forbiddenCode: string[];
  approvedImports: string[];
  owner?: string;
  pageId: string;
  version: number;
}

/** What a page says about itself outside its body. */
export interface AdrDocumentMeta {
  id: string;
  pageId: string;
  version: number;
  title?: string;
  owner?: string;
}

export type AdrDocumentSource =
  { format: "adf"; content: unknown } | { format: "markdown"; content: string };

type ListField = "pathScopes" | "forbiddenImports" | "forbiddenCode" | "approvedImports";

const STATUS_BY_WORD: ReadonlyMap<string, AdrStatus> = new Map([
  ["proposed", "Proposed"],
  ["accepted", "Accepted"],
  ["approved", "Accepted"],
  ["rejected", "Rejected"],
  ["deprecated", "Deprecated"],
  ["superseded", "Superseded"],
  ["replaced", "Superseded"],
]);
const STATUS_CHOICES = "Proposed, Accepted, Rejected, Deprecated or Superseded";
const REPLACED_BY = /\b(?:superseded|replaced)\s+by\b/iu;
const ADR_ID = /\bADR[\s_-]?(\d{1,6})\b/iu;
const ADR_ID_AT_START = /^\s*ADR[\s_-]?\d{1,6}\b[\s:.–—-]*/iu;
const NO_VALUE = /^(?:none|n\/a|nothing|tbd|[–—-])(?:[\s.,].*)?$/iu;
const PLAIN_REMARK = /(?:\s+[–—-]\s|:\s).*$/u;
const CODE_REMARK = /\s+[–—-]\s.*$/u;

export function parseAdrDocument(source: AdrDocumentSource, meta: AdrDocumentMeta): AdrContract {
  return source.format === "markdown"
    ? parseMarkdownAdr(source.content, meta)
    : parseAdfAdr(source.content, meta);
}

export function parseMarkdownAdr(markdown: string, meta: AdrDocumentMeta): AdrContract {
  if (markdown.trim() === "") {
    throw new InvalidAdrContractError(`ADR "${meta.id.trim()}" is an empty document.`);
  }
  return buildContract(extractMarkdownSections(markdown), meta);
}

export function parseAdfAdr(adf: unknown, meta: AdrDocumentMeta): AdrContract {
  return buildContract(extractAdfSections(adf, meta), meta);
}

/** The ADR number in a page title, a sentence or a link, such as `ADR-012`. */
export function readAdrId(text: string): string | undefined {
  const digits = ADR_ID.exec(text)?.[1];
  return digits === undefined ? undefined : `ADR-${digits}`;
}

export function findAdrIds(text: string): string[] {
  const matches = text.matchAll(new RegExp(ADR_ID, "giu"));
  return [...new Set([...matches].map((match) => `ADR-${match[1] ?? ""}`))];
}

/** `ADR-7` and `ADR-007` are the same decision. */
export function isSameAdr(left: string, right: string): boolean {
  return adrNumber(left) === adrNumber(right);
}

export function adrNumber(id: string): string {
  return id.replace(/\D/gu, "").replace(/^0+(?=\d)/u, "");
}

function buildContract(sections: AdrDocumentSection[], meta: AdrDocumentMeta): AdrContract {
  const id = requireText(meta.id, "an ADR id");
  const pageId = requireText(meta.pageId, `the Confluence page id of ADR "${id}"`);
  if (!Number.isInteger(meta.version) || meta.version < 1) {
    throw new InvalidAdrContractError(
      `ADR "${id}" must carry a positive integer page version, got ${String(meta.version)}`,
    );
  }

  const rawStatus = firstValue(sections, "status");
  const status = readStatus(rawStatus);
  const supersededBy = readAdrId(firstValue(sections, "supersededBy") ?? rawStatus ?? "");
  if (status === "Superseded" && supersededBy === undefined) {
    throw new InvalidAdrContractError(
      'This ADR is superseded but does not say by what. Add a "Replaced by" line, such as ADR-12.',
    );
  }

  const pathScopes = readList(sections, "pathScopes");
  if (status === "Accepted" && pathScopes.length === 0) {
    throw new InvalidAdrContractError(
      'Add an "Applies to" list with the paths this ADR governs, such as services/payments/**.',
    );
  }

  const owner = firstValue(sections, "owner") ?? cleanText(meta.owner);
  return {
    id,
    title: readTitle(sections, meta),
    status,
    ...(status === "Superseded" && supersededBy !== undefined ? { supersededBy } : {}),
    pathScopes,
    forbiddenImports: readList(sections, "forbiddenImports"),
    forbiddenCode: readList(sections, "forbiddenCode"),
    approvedImports: readList(sections, "approvedImports"),
    ...(owner === undefined ? {} : { owner }),
    pageId,
    version: meta.version,
  };
}

function readTitle(sections: AdrDocumentSection[], meta: AdrDocumentMeta): string {
  const title =
    firstValue(sections, "title") ??
    cleanText(meta.title) ??
    cleanText(readDocumentTitle(sections));
  if (title === undefined) {
    throw new InvalidAdrContractError(`ADR "${meta.id.trim()}" is missing a page title`);
  }
  return cleanText(title.replace(ADR_ID_AT_START, "")) ?? title;
}

function readStatus(raw: string | undefined): AdrStatus {
  if (raw === undefined) {
    throw new InvalidAdrContractError(`Add a Status line: ${STATUS_CHOICES}.`);
  }
  const firstWord = /\p{L}+/u.exec(raw)?.[0].toLowerCase() ?? "";
  const status = REPLACED_BY.test(raw) ? "Superseded" : STATUS_BY_WORD.get(firstWord);
  if (status === undefined) {
    throw new InvalidAdrContractError(`The status "${raw}" is not one of ${STATUS_CHOICES}.`);
  }
  return status;
}

/** Text in backticks is exact. Anything else is split on commas and loses its remarks. */
function readList(sections: AdrDocumentSection[], field: ListField): string[] {
  const values = readFieldValues(sections, field).flatMap((raw) => {
    const exact = [...raw.matchAll(/`([^`]+)`/gu)].map((match) => match[1] ?? "");
    return exact.length > 0 ? exact : readPlainValues(raw, field);
  });
  const cleaned = [...new Set(values.map((value) => value.trim()))].filter((value) => value !== "");
  const unsupported =
    field === "pathScopes" ? cleaned.find((value) => /[{}]|^!/u.test(value)) : undefined;
  if (unsupported !== undefined) {
    throw new InvalidAdrContractError(
      `"${unsupported}" under "Applies to" uses braces or "!". List each path in its own bullet instead.`,
    );
  }
  return cleaned;
}

function readPlainValues(raw: string, field: ListField): string[] {
  if (field === "forbiddenCode") {
    return keepValues(raw.split(/,\s|\n/u).map((part) => part.replace(CODE_REMARK, "")));
  }
  const values = keepValues(
    raw
      .replace(/\s\([^)]*\)/gu, "")
      .split(/[,\n]/u)
      .map((part) => part.trim().replace(PLAIN_REMARK, "")),
  );
  const sentence = values.find((value) => /\s/u.test(value));
  if (sentence !== undefined) {
    throw new InvalidAdrContractError(describeSentence(sentence, field));
  }
  return values;
}

function keepValues(parts: string[]): string[] {
  return parts.map((part) => part.trim()).filter((part) => part !== "" && !NO_VALUE.test(part));
}

function describeSentence(value: string, field: ListField): string {
  if (field === "pathScopes") {
    return `"${value}" under "Applies to" is not a path. List one path per bullet, such as services/payments/**.`;
  }
  const label = field === "forbiddenImports" ? "Forbidden imports" : "Use instead";
  return `"${value}" under "${label}" is not a package name. List one package per bullet, such as axios.`;
}

function firstValue(sections: AdrDocumentSection[], field: AdrField): string | undefined {
  return readFieldValues(sections, field)
    .map((value) => cleanText(value.replace(/`/gu, "")))
    .find((value) => value !== undefined);
}

function requireText(value: string, label: string): string {
  const text = cleanText(value);
  if (text === undefined) {
    throw new InvalidAdrContractError(`ADR documents must carry ${label}`);
  }
  return text;
}

function cleanText(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === "" ? undefined : trimmed;
}
