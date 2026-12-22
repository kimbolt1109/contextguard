/** One changed line. `number` is null when the diff has no hunk header to count from. */
export interface DiffLine {
  readonly number: number | null;
  readonly text: string;
}

export type ChangeKind = "added" | "modified" | "deleted" | "renamed";

export interface ChangedFile {
  readonly path: string;
  readonly kind: ChangeKind;
  readonly addedLines: readonly DiffLine[];
  readonly removedLines: readonly DiffLine[];
}

interface FileDraft {
  path: string;
  kind: ChangeKind;
  addedLines: DiffLine[];
  removedLines: DiffLine[];
  openedByGitHeader: boolean;
  hasHunks: boolean;
}

interface Hunk {
  oldLine: number;
  newLine: number;
  oldLeft: number;
  newLeft: number;
}

const GIT_HEADER = /^diff --git "?[aciow]\/(.+?)"? "?[bciow]\/(.+?)"?$/u;
const GIT_HEADER_WITHOUT_PREFIX = /^diff --git (\S+) (\S+)$/u;
const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/u;
const RENAME_PREFIX = "rename to ";

/**
 * Reads a unified diff (git, GitHub, Bitbucket or plain `diff -u`) into changed files.
 * Line numbers come from the hunk headers, so they are the numbers a reviewer sees.
 */
export function parseUnifiedDiff(diff: string): ChangedFile[] {
  const reader = new DiffReader();
  for (const line of diff.split(/\r?\n/u)) {
    reader.read(line);
  }
  return reader.files();
}

export function looksLikeDiff(text: string): boolean {
  return parseUnifiedDiff(text).some(
    (file) => file.addedLines.length > 0 || file.removedLines.length > 0,
  );
}

class DiffReader {
  private readonly drafts: FileDraft[] = [];
  private file: FileDraft | null = null;
  private hunk: Hunk | null = null;
  private oldPath: string | null = null;

  read(line: string): void {
    if (!this.readHunkLine(line) && !this.readHeader(line)) {
      this.readLineOutsideHunk(line);
    }
  }

  files(): ChangedFile[] {
    return this.drafts.map(({ path, kind, addedLines, removedLines }) => ({
      path,
      kind,
      addedLines,
      removedLines,
    }));
  }

  private readHunkLine(line: string): boolean {
    const { file, hunk } = this;
    if (file === null || hunk === null || (hunk.oldLeft <= 0 && hunk.newLeft <= 0)) {
      return false;
    }
    if (line.startsWith("diff --git ") || HUNK_HEADER.test(line)) {
      return false;
    }
    if (line.startsWith("+")) {
      file.addedLines.push({ number: hunk.newLine, text: line.slice(1) });
      hunk.newLine += 1;
      hunk.newLeft -= 1;
    } else if (line.startsWith("-")) {
      file.removedLines.push({ number: hunk.oldLine, text: line.slice(1) });
      hunk.oldLine += 1;
      hunk.oldLeft -= 1;
    } else if (!line.startsWith("\\")) {
      hunk.oldLine += 1;
      hunk.newLine += 1;
      hunk.oldLeft -= 1;
      hunk.newLeft -= 1;
    }
    return true;
  }

  private readHeader(line: string): boolean {
    const gitHeader = GIT_HEADER.exec(line) ?? GIT_HEADER_WITHOUT_PREFIX.exec(line);
    if (gitHeader !== null) {
      this.open(gitHeader[2] ?? "", "modified", true);
      return true;
    }

    const hunkHeader = HUNK_HEADER.exec(line);
    if (hunkHeader !== null) {
      this.startHunk(hunkHeader);
      return true;
    }

    if (this.file !== null && this.file.openedByGitHeader && !this.file.hasHunks) {
      if (this.readGitDetail(this.file, line)) {
        return true;
      }
    }

    if (line.startsWith("--- ")) {
      this.oldPath = readPath(line);
      return true;
    }
    if (line.startsWith("+++ ")) {
      this.readNewPath(readPath(line));
      return true;
    }
    return false;
  }

  private readGitDetail(file: FileDraft, line: string): boolean {
    if (line.startsWith("new file mode")) {
      file.kind = "added";
      return true;
    }
    if (line.startsWith("deleted file mode")) {
      file.kind = "deleted";
      return true;
    }
    if (line.startsWith(RENAME_PREFIX)) {
      file.kind = "renamed";
      file.path = line.slice(RENAME_PREFIX.length).trim();
      return true;
    }
    return false;
  }

  private startHunk(header: RegExpExecArray): void {
    if (this.file === null) {
      return;
    }
    this.file.hasHunks = true;
    this.hunk = {
      oldLine: Number(header[1]),
      oldLeft: Number(header[2] ?? "1"),
      newLine: Number(header[3]),
      newLeft: Number(header[4] ?? "1"),
    };
  }

  private readNewPath(newPath: string | null): void {
    const oldPath = this.oldPath;
    this.oldPath = null;
    if (this.file !== null && this.file.openedByGitHeader && !this.file.hasHunks) {
      return;
    }
    if (newPath !== null) {
      this.open(newPath, oldPath === null ? "added" : "modified", false);
    } else if (oldPath !== null) {
      this.open(oldPath, "deleted", false);
    }
  }

  private readLineOutsideHunk(line: string): void {
    if (this.file === null || this.file.hasHunks) {
      return;
    }
    if (line.startsWith("+")) {
      this.file.addedLines.push({ number: null, text: line.slice(1) });
    } else if (line.startsWith("-")) {
      this.file.removedLines.push({ number: null, text: line.slice(1) });
    }
  }

  private open(path: string, kind: ChangeKind, openedByGitHeader: boolean): void {
    this.file = {
      path,
      kind,
      addedLines: [],
      removedLines: [],
      openedByGitHeader,
      hasHunks: false,
    };
    this.hunk = null;
    this.oldPath = null;
    this.drafts.push(this.file);
  }
}

/** The path on a `---` or `+++` line, or null for `/dev/null`. */
function readPath(line: string): string | null {
  const raw = (line.slice(4).split("\t")[0] ?? "").trim().replace(/^"|"$/gu, "");
  return raw === "/dev/null" || raw === "" ? null : raw.replace(/^[ab]\//u, "");
}
