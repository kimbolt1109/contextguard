import api, { fetch, route } from "@forge/api";

import type { AppPorts } from "@/domain/appPorts";
import { asObject, asText } from "@/lib/json";

import { createPracticeRecord, createWaiverStore } from "./appStorage";
import { readJson } from "./atlassianResponse";
import { createConfluencePages } from "./confluencePages";
import { createJiraIssues } from "./jiraIssues";
import { createPracticeWorkspace } from "./practiceWorkspace";
import { createPullRequestDiffs } from "./pullRequests";

/** Everything ContextGuard needs, from the site it is installed on. */
export function createAtlassianAdapters(): AppPorts {
  return {
    issues: createJiraIssues(),
    adrPages: createConfluencePages(),
    pullRequests: createPullRequestDiffs((url, init) => fetch(url, init)),
    waivers: createWaiverStore(),
    practiceRecords: createPracticeRecord(),
    practiceWorkspace: createPracticeWorkspace(),
    getSiteUrl: async () => {
      const site = await readJson(
        api.asApp().requestJira(route`/rest/api/3/serverInfo`),
        "read the address of this site",
      );
      return asText(asObject(site).baseUrl);
    },
  };
}
