export type JsonObject = Readonly<Record<string, unknown>>;

/** The value itself, or an empty object when it is anything else. */
export function asObject(value: unknown): JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

export function asList(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Follows keys such as `extension`, `issue`, and gives an empty object where the path ends. */
export function readPath(value: unknown, ...keys: string[]): JsonObject {
  return keys.reduce<JsonObject>((node, key) => asObject(node[key]), asObject(value));
}
