import { hasWildcard, matchesWildcard } from "./glob";

interface FileType {
  readonly lineComment: "//" | "#" | null;
  /** What separates a package from a path inside it: `axios/lib`, `requests.auth`. */
  readonly separator: string;
  readonly read: (code: string) => string[];
}

export type Readability = "readable" | "unknown-language" | "not-code";

const JS_FROM = /(?:^|;)\s*(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"']+)["']/gu;
const JS_BARE = /(?:^|;)\s*import\s*["']([^"']+)["']/gu;
const JS_LAST_LINE = /^[^"'`]*\}\s*from\s*["']([^"']+)["']/gu;
const JS_CALL = /\b(?:require(?:\.resolve)?|import)\s*\(\s*["'`]([^"'`]+)["'`]/gu;
const VERSION_VALUE =
  /^(?:[\^~<>=]*\s*\d|\*$|latest$|next$|workspace:|npm:|file:|link:|git|https?:)/u;

const SCRIPT: FileType = {
  lineComment: "//",
  separator: "/",
  read: (code) => captures(code, JS_FROM, JS_BARE, JS_LAST_LINE, JS_CALL),
};
const JVM: FileType = {
  lineComment: "//",
  separator: ".",
  read: (code) => captures(code, /^\s*import\s+(?:static\s+)?([\w.]*\w)/gu),
};
const C_FAMILY: FileType = {
  lineComment: "//",
  separator: "/",
  read: (code) => captures(code, /^\s*#\s*(?:include|import)\s*[<"]([^>"]+)[>"]/gu),
};

const TYPES_BY_EXTENSION: ReadonlyMap<string, FileType> = new Map<string, FileType>([
  ...["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts", "vue", "svelte"].map(
    (extension) => [extension, SCRIPT] as const,
  ),
  ...["java", "kt", "kts", "scala", "groovy"].map((extension) => [extension, JVM] as const),
  ...["c", "h", "cc", "cpp", "hpp"].map((extension) => [extension, C_FAMILY] as const),
  ["py", { lineComment: "#", separator: ".", read: readPython }],
  [
    "go",
    {
      lineComment: "//",
      separator: "/",
      read: (code) =>
        captures(
          code,
          /^\s*import\s+(?:[\w.]+\s+)?"([^"\s]+)"/gu,
          /^\s*(?:[\w.]+\s+)?"([^"\s]+)"\s*$/gu,
        ),
    },
  ],
  [
    "cs",
    {
      lineComment: "//",
      separator: ".",
      read: (code) =>
        captures(code, /^\s*(?:global\s+)?using\s+(?:static\s+)?(?:\w+\s*=\s*)?([\w.]+)\s*;/gu),
    },
  ],
  [
    "rb",
    {
      lineComment: "#",
      separator: "/",
      read: (code) =>
        captures(code, /^\s*(?:require|require_relative|load)\s*\(?\s*["']([^"']+)["']/gu),
    },
  ],
  [
    "rs",
    {
      lineComment: "//",
      separator: "::",
      read: (code) =>
        captures(
          code,
          /^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+(?:::)?([\w:]*\w)/gu,
          /^\s*extern\s+crate\s+(\w+)/gu,
        ),
    },
  ],
  [
    "php",
    {
      lineComment: "//",
      separator: "\\",
      read: (code) => captures(code, /^\s*use\s+(?:function\s+|const\s+)?\\?([\w\\]*\w)/gu),
    },
  ],
  [
    "swift",
    {
      lineComment: "//",
      separator: ".",
      read: (code) => captures(code, /^\s*(?:@\w+\s+)*import\s+(?:\w+\s+)?([\w.]*\w)/gu),
    },
  ],
  [
    "dart",
    {
      lineComment: "//",
      separator: "/",
      read: (code) => captures(code, /^\s*(?:import|export)\s+["'](?:package:)?([^"']+)["']/gu),
    },
  ],
]);

/** Dependency lists: adding a forbidden package there counts as importing it. */
const TYPES_BY_FILE_NAME: ReadonlyArray<readonly [RegExp, FileType]> = [
  [
    /^(?:package|composer)\.json$/u,
    { lineComment: null, separator: "/", read: readJsonDependency },
  ],
  [
    /^(?:requirements|constraints)[\w.-]*\.txt$/u,
    {
      lineComment: "#",
      separator: ".",
      read: (code) =>
        captures(code, /^\s*([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*(?:[=<>~!;@]|$)/gu),
    },
  ],
  [
    /^pyproject\.toml$/u,
    {
      lineComment: "#",
      separator: ".",
      read: (code) =>
        captures(
          code,
          /^\s*["']([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*(?:[=<>~!;@][^"']*)?["']\s*,?\s*$/gu,
          /^\s*([A-Za-z0-9][\w.-]*)\s*=\s*(?:["'][\^~<>=*\d]|\{)/gu,
        ),
    },
  ],
  [
    /^Cargo\.toml$/u,
    {
      lineComment: "#",
      separator: "::",
      read: (code) => captures(code, /^\s*([\w-]+)\s*=\s*(?:["'][\^~<>=*\d]|\{)/gu),
    },
  ],
  [
    /^go\.mod$/u,
    {
      lineComment: "//",
      separator: "/",
      read: (code) => captures(code, /^\s*(?:require\s+)?((?:[\w-]+\.)+[\w-]+\/[\w./~-]+)\s+v\d/gu),
    },
  ],
  [
    /^Gemfile$/u,
    {
      lineComment: "#",
      separator: "/",
      read: (code) => captures(code, /^\s*gem\s+["']([^"']+)["']/gu),
    },
  ],
  [
    /^pom\.xml$/u,
    {
      lineComment: null,
      separator: ".",
      read: (code) => captures(code, /<(?:artifactId|groupId)>\s*([^<\s]+)\s*</gu),
    },
  ],
  [
    /^build\.gradle(?:\.kts)?$/u,
    {
      lineComment: "//",
      separator: ":",
      read: (code) =>
        captures(
          code,
          /\b(?:implementation|api|compileOnly|runtimeOnly|testImplementation|kapt)\s*\(?\s*["']([^"':]+:[^"':]+)/gu,
        ),
    },
  ],
  [
    /\.csproj$/u,
    {
      lineComment: null,
      separator: ".",
      read: (code) => captures(code, /<PackageReference\s+Include\s*=\s*"([^"]+)"/gu),
    },
  ],
];

const NOT_CODE =
  /\.(?:md|mdx|txt|rst|adoc|json|ya?ml|toml|lock|xml|html?|css|scss|less|svg|png|jpe?g|gif|webp|ico|csv|snap|pdf)$/iu;

/** Whether imports in a file can be read, so a gap is reported instead of passed over. */
export function readabilityOf(filePath: string): Readability {
  if (fileTypeOf(filePath) !== undefined) {
    return "readable";
  }
  return NOT_CODE.test(filePath) ? "not-code" : "unknown-language";
}

/** Every module or package one line imports. Comments never count. */
export function readImports(filePath: string, line: string): string[] {
  const type = fileTypeOf(filePath);
  return type === undefined ? [] : type.read(stripComments(line, type.lineComment));
}

/** The rules one line meets by importing a module they name. */
export function matchingImportRules(
  filePath: string,
  line: string,
  rules: readonly string[],
): string[] {
  const type = fileTypeOf(filePath);
  if (type === undefined || rules.length === 0) {
    return [];
  }
  const modules = readImports(filePath, line).flatMap((name) => [
    name,
    ...resolveRelative(filePath, name),
  ]);
  return rules.filter((rule) => modules.some((name) => isModule(name, rule, type.separator)));
}

/** The rules one line meets by containing code they name. Comments never count. */
export function matchingCodeRules(
  filePath: string,
  line: string,
  rules: readonly string[],
): string[] {
  if (rules.length === 0 || readabilityOf(filePath) === "not-code") {
    return [];
  }
  const type = fileTypeOf(filePath);
  const code = type === undefined ? line : stripComments(line, type.lineComment);
  return rules.filter((rule) => containsCode(code, rule.trim()));
}

/** `axios` covers `axios` and `axios/lib/x`, never `axios-retry`. */
function isModule(name: string, rule: string, separator: string): boolean {
  const module = withoutNodePrefix(name);
  const wanted = withoutNodePrefix(rule.trim());
  if (wanted === "") {
    return false;
  }
  if (hasWildcard(wanted)) {
    return matchesWildcard(module, wanted);
  }
  return module === wanted || module.startsWith(`${wanted}${separator}`);
}

/** Whole words only, so a rule for `eval(` does not match `retrieval(`. */
function containsCode(code: string, wanted: string): boolean {
  if (wanted === "") {
    return false;
  }
  const isWord = (character: string | undefined): boolean => /\w/u.test(character ?? "");
  for (let at = code.indexOf(wanted); at !== -1; at = code.indexOf(wanted, at + 1)) {
    const end = at + wanted.length;
    const startsInsideWord = isWord(wanted[0]) && isWord(code[at - 1]);
    const endsInsideWord = isWord(wanted.at(-1)) && isWord(code[end]);
    if (!startsInsideWord && !endsInsideWord) {
      return true;
    }
  }
  return false;
}

/** `../legacy/client` seen from its file, so a rule can name a folder of the repository. */
function resolveRelative(filePath: string, name: string): string[] {
  if (!/^\.{1,2}\//u.test(name)) {
    return [];
  }
  const folders = filePath.replace(/\\/gu, "/").split("/").slice(0, -1);
  for (const segment of name.split("/")) {
    if (segment === "..") {
      folders.pop();
    } else if (segment !== ".") {
      folders.push(segment);
    }
  }
  return [folders.join("/")];
}

function withoutNodePrefix(name: string): string {
  return name.replace(/^node:/u, "");
}

function fileTypeOf(filePath: string): FileType | undefined {
  const name = filePath.split(/[\\/]/u).pop() ?? "";
  const dependencyList = TYPES_BY_FILE_NAME.find(([pattern]) => pattern.test(name));
  if (dependencyList !== undefined) {
    return dependencyList[1];
  }
  return TYPES_BY_EXTENSION.get(/\.([A-Za-z0-9]+)$/u.exec(name)?.[1]?.toLowerCase() ?? "");
}

function readPython(code: string): string[] {
  const from = /^\s*from\s+([.\w]+)\s+import\b/u.exec(code)?.[1];
  if (from !== undefined) {
    return [from];
  }
  const names = /^\s*import\s+(.+)$/u.exec(code)?.[1] ?? "";
  return names
    .split(",")
    .map((name) => name.trim().split(/\s+/u)[0] ?? "")
    .filter((name) => /^[.\w]+$/u.test(name));
}

function readJsonDependency(code: string): string[] {
  const entry = /^\s*"((?:@[\w.-]+\/)?[\w./-]+)"\s*:\s*"([^"]*)"/u.exec(code);
  const name = entry?.[1];
  return name !== undefined && VERSION_VALUE.test(entry?.[2] ?? "") ? [name] : [];
}

function captures(code: string, ...patterns: RegExp[]): string[] {
  const found = new Set<string>();
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) {
      if (match[1] !== undefined) {
        found.add(match[1]);
      }
    }
  }
  return [...found];
}

function stripComments(line: string, marker: FileType["lineComment"]): string {
  if (marker === null) {
    return line;
  }
  if (marker === "#") {
    return cutAtMarker(line, "#");
  }
  if (/^\s*\*/u.test(line)) {
    return "";
  }
  return cutAtMarker(line.replace(/\/\*.*?\*\//gu, " "), "//", "/*");
}

function cutAtMarker(line: string, ...markers: string[]): string {
  let quote: string | null = null;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index] ?? "";
    if (quote !== null) {
      if (character === "\\") {
        index += 1;
      } else if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'" || character === "`") {
      quote = character;
    } else if (markers.some((marker) => line.startsWith(marker, index))) {
      return line.slice(0, index);
    }
  }
  return line;
}
