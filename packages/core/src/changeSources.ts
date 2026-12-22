import { looksLikeDiff } from "./diff";

export interface PullRequestRef {
  readonly host: "github" | "bitbucket";
  readonly owner: string;
  readonly repository: string;
  readonly number: number;
}

/** A change an issue points at: a public pull request, or a diff pasted into the issue. */
export type ChangeSource =
  | {
      readonly kind: "pull-request";
      readonly id: string;
      readonly title: string;
      readonly url: string;
      readonly pullRequest: PullRequestRef;
    }
  | {
      readonly kind: "pasted-diff";
      readonly id: string;
      readonly title: string;
      readonly diff: string;
    };

/** One piece of text in an issue, with the place a reader would find it. */
export interface IssueText {
  readonly place: string;
  readonly text: string;
}

const GITHUB_PULL_REQUEST =
  /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/pull\/(\d{1,9})\b/gu;
const BITBUCKET_PULL_REQUEST =
  /https?:\/\/bitbucket\.org\/([A-Za-z0-9_-]{1,62})\/([A-Za-z0-9._-]{1,128})\/pull-requests\/(\d{1,9})\b/gu;
const ONLY_DOTS = /^\.+$/u;

/**
 * Finds every change an issue points at, pull requests first. The links are rebuilt from
 * their validated parts, so issue text can never choose the address the app calls. A link
 * inside a pasted diff belongs to the code, not to the issue.
 */
export function findChangeSources(texts: readonly IssueText[]): ChangeSource[] {
  const pullRequests = new Map<string, ChangeSource>();
  const diffs: ChangeSource[] = [];

  for (const { place, text } of texts) {
    if (looksLikeDiff(text)) {
      diffs.push({
        kind: "pasted-diff",
        id: `diff-${String(diffs.length + 1)}`,
        title: `Diff in ${place}`,
        diff: text,
      });
      continue;
    }
    for (const reference of findPullRequests(text)) {
      const source = describePullRequest(reference);
      if (!pullRequests.has(source.id)) {
        pullRequests.set(source.id, source);
      }
    }
  }

  return [...pullRequests.values(), ...diffs];
}

function describePullRequest(reference: PullRequestRef): ChangeSource {
  const { host, owner, repository, number } = reference;
  const path = `${owner}/${repository}`;
  return {
    kind: "pull-request",
    id: `${host}:${path}#${String(number)}`,
    title: `${path} #${String(number)}`,
    url:
      host === "github"
        ? `https://github.com/${path}/pull/${String(number)}`
        : `https://bitbucket.org/${path}/pull-requests/${String(number)}`,
    pullRequest: reference,
  };
}

function findPullRequests(text: string): PullRequestRef[] {
  return [
    ...readReferences(text, GITHUB_PULL_REQUEST, "github"),
    ...readReferences(text, BITBUCKET_PULL_REQUEST, "bitbucket"),
  ];
}

function readReferences(
  text: string,
  pattern: RegExp,
  host: PullRequestRef["host"],
): PullRequestRef[] {
  return [...text.matchAll(pattern)]
    .map((match) => ({
      host,
      owner: match[1] ?? "",
      repository: match[2] ?? "",
      number: Number(match[3]),
    }))
    .filter((reference) => !ONLY_DOTS.test(reference.repository) && reference.number > 0);
}
