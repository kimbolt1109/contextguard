import {
  SourceUnavailableError,
  type PullRequestDiffPort,
  type PullRequestRef,
} from "@contextguard/core";
import type { FetchMethod } from "@forge/api";

const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  "github.com",
  "patch-diff.githubusercontent.com",
  "api.bitbucket.org",
]);
const MAX_REDIRECTS = 3;
const MAX_DIFF_CHARACTERS = 2_000_000;
const TIMEOUT_MS = 8_000;
const PASTE_INSTEAD = "Paste its diff into a comment as a code block, and it will be checked.";

/** Reads public diffs without an account, so private code never passes through the app. */
export function createPullRequestDiffs(fetchUrl: FetchMethod): PullRequestDiffPort {
  return {
    loadDiff: async (pullRequest) => {
      let url = buildDiffUrl(pullRequest);
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
        const response = await request(fetchUrl, url);
        const target = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && target !== null) {
          url = followRedirect(url, target);
          continue;
        }
        if (!response.ok) {
          throw new SourceUnavailableError(explainStatus(response.status), response.status);
        }
        const diff = await response.text();
        if (diff.length > MAX_DIFF_CHARACTERS) {
          throw new SourceUnavailableError(
            "Its diff is larger than the 2 MB ContextGuard reads. Split the change if you can.",
          );
        }
        return diff;
      }
      throw new SourceUnavailableError(`Its address keeps redirecting. ${PASTE_INSTEAD}`);
    },
  };
}

function buildDiffUrl({ host, owner, repository, number }: PullRequestRef): string {
  const path = `${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
  return host === "github"
    ? `https://github.com/${path}/pull/${String(number)}.diff`
    : `https://api.bitbucket.org/2.0/repositories/${path}/pullrequests/${String(number)}/diff`;
}

async function request(fetchUrl: FetchMethod, url: string): ReturnType<FetchMethod> {
  try {
    return await fetchUrl(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "no reason given";
    throw new SourceUnavailableError(
      `${new URL(url).hostname} did not answer (${reason}). Try again in a minute.`,
    );
  }
}

/** Only the hosts that serve diffs, so a redirect can never send the app somewhere else. */
function followRedirect(from: string, target: string): string {
  const url = new URL(target, from);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new SourceUnavailableError(`It is not public. ${PASTE_INSTEAD}`);
  }
  return url.href;
}

function explainStatus(status: number): string {
  if (status === 401 || status === 403 || status === 404) {
    return `It is private or does not exist. ${PASTE_INSTEAD}`;
  }
  return status === 429
    ? "Too many requests were made just now. Try again in a few minutes."
    : `Its server answered with status ${String(status)}. Try again in a minute.`;
}
