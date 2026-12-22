const ANY_FOLDERS = "**";

/**
 * Whether an "Applies to" entry covers a file. `**` spans folders, `*` and `?` stay inside
 * one, and a plain folder name covers everything below it.
 */
export function matchesPathScope(filePath: string, scope: string): boolean {
  const path = splitPath(filePath);
  const pattern = splitPath(scope).flatMap(separateFolderWildcard);
  if (path.length === 0 || pattern.length === 0) {
    return false;
  }
  if (!hasWildcard(scope)) {
    pattern.push(ANY_FOLDERS);
  }

  let reached = new Set([0]);
  for (const segment of pattern) {
    const next = new Set<number>();
    for (const start of reached) {
      if (segment === ANY_FOLDERS) {
        for (let end = start; end <= path.length; end += 1) {
          next.add(end);
        }
      } else if (start < path.length && matchesWildcard(path[start] ?? "", segment)) {
        next.add(start + 1);
      }
    }
    reached = next;
  }
  return reached.has(path.length);
}

/**
 * `*` is any run of characters and `?` is one. It keeps a single retry point instead of
 * building a regular expression, so no pattern on a page can make a check run away.
 */
export function matchesWildcard(value: string, pattern: string): boolean {
  let valueIndex = 0;
  let patternIndex = 0;
  let starIndex = -1;
  let retryFrom = 0;

  while (valueIndex < value.length) {
    const wanted = pattern[patternIndex];
    if (wanted === "*") {
      starIndex = patternIndex;
      retryFrom = valueIndex;
      patternIndex += 1;
    } else if (wanted === "?" || wanted === value[valueIndex]) {
      valueIndex += 1;
      patternIndex += 1;
    } else if (starIndex !== -1) {
      retryFrom += 1;
      valueIndex = retryFrom;
      patternIndex = starIndex + 1;
    } else {
      return false;
    }
  }
  return /^\**$/u.test(pattern.slice(patternIndex));
}

export function hasWildcard(pattern: string): boolean {
  return /[*?]/u.test(pattern);
}

function splitPath(value: string): string[] {
  return value
    .trim()
    .split(/[\\/]+/u)
    .filter((segment) => segment !== "" && segment !== ".");
}

/** `**.ts` means "a .ts file in any folder", so it reads as `**` then `*.ts`. */
function separateFolderWildcard(segment: string): string[] {
  const position = segment.indexOf(ANY_FOLDERS);
  if (position === -1 || segment === ANY_FOLDERS) {
    return [segment];
  }
  const before = segment.slice(0, position);
  const after = segment.slice(position + ANY_FOLDERS.length);
  return [
    ...(before === "" ? [] : [`${before}*`]),
    ANY_FOLDERS,
    ...(after === "" ? [] : [`*${after}`]),
  ];
}
