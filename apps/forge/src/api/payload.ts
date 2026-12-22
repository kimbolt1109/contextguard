import { InvalidInputError } from "@contextguard/core";

import { asText, type JsonObject } from "@/lib/json";

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,30}-\d{1,9}$/u;

export function readOptionalText(payload: JsonObject, field: string): string | undefined {
  const text = asText(payload[field]).trim();
  return text === "" ? undefined : text;
}

/** `label` ends the sentence "Send ...", for example "the text of a diff". */
export function readText(payload: JsonObject, field: string, label: string): string {
  const text = readOptionalText(payload, field);
  if (text === undefined) {
    throw new InvalidInputError(`Send ${label}.`);
  }
  return text;
}

export function readIssueKey(payload: JsonObject, field: string): string {
  const key = readOptionalText(payload, field)?.toUpperCase();
  if (key === undefined || !ISSUE_KEY.test(key)) {
    throw new InvalidInputError("Send a Jira issue key, such as SHOP-12.");
  }
  return key;
}
