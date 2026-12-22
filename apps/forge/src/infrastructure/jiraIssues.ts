import { NotFoundError, type IssuePermission, type JiraIssuesPort } from "@contextguard/core";
import api, { route } from "@forge/api";

import { readIssueTexts } from "@/domain/issueTexts";
import { asList, asObject, asText, readPath } from "@/lib/json";

import { isRefusal, readJson } from "./atlassianResponse";

const MAX_COMMENTS = 100;
const JSON_HEADERS = { Accept: "application/json", "Content-Type": "application/json" };

export function createJiraIssues(): JiraIssuesPort {
  return {
    getIssue: async (issueKey) => {
      const jira = api.asApp();
      const action = `read ${issueKey}`;
      try {
        const [issue, comments, links] = await Promise.all([
          readJson(
            jira.requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`),
            action,
          ),
          readJson(
            jira.requestJira(
              route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=${String(MAX_COMMENTS)}`,
            ),
            action,
          ),
          loadWebLinks(issueKey, action),
        ]);
        const fields = readPath(issue, "fields");
        return {
          key: asText(asObject(issue).key),
          summary: asText(fields.summary),
          texts: readIssueTexts({
            description: fields.description,
            comments: asList(asObject(comments).comments).map((comment) => asObject(comment).body),
            links,
          }),
        };
      } catch (error) {
        throw isRefusal(error, 404)
          ? new NotFoundError(`${issueKey} does not exist, or ContextGuard may not see it.`)
          : error;
      }
    },

    hasPermission: async (issueKey, accountId, permission) => {
      const action = `check who may use ${issueKey}`;
      const jira = api.asApp();
      try {
        const issue = await readJson(
          jira.requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`),
          action,
        );
        const issueId = Number(asObject(issue).id);
        const answer = await readJson(
          jira.requestJira(route`/rest/api/3/permissions/check`, {
            method: "POST",
            headers: JSON_HEADERS,
            body: JSON.stringify({
              accountId,
              projectPermissions: [{ issues: [issueId], permissions: [permission] }],
            }),
          }),
          action,
        );
        return asList(asObject(answer).projectPermissions)
          .map(asObject)
          .some(
            (grant) => grant.permission === permission && asList(grant.issues).includes(issueId),
          );
      } catch (error) {
        if (isRefusal(error, 404)) {
          return false;
        }
        if (isRefusal(error, 401, 403)) {
          return hasOwnPermission(issueKey, permission, action);
        }
        throw error;
      }
    },

    addComment: async (issueKey, body) => {
      await readJson(
        api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ body }),
        }),
        `comment on ${issueKey}`,
      );
    },
  };
}

/** Jira refuses this list when the site has issue links switched off. */
async function loadWebLinks(issueKey: string, action: string): Promise<string[]> {
  try {
    const links = await readJson(
      api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`),
      action,
    );
    return asList(links)
      .map((link) => asText(readPath(link, "object").url))
      .filter((url) => url !== "");
  } catch (error) {
    if (isRefusal(error, 403)) {
      return [];
    }
    throw error;
  }
}

/** Asks Jira as the person themselves, for sites that do not let the app ask about others. */
async function hasOwnPermission(
  issueKey: string,
  permission: IssuePermission,
  action: string,
): Promise<boolean> {
  try {
    const answer = await readJson(
      api
        .asUser()
        .requestJira(
          route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=${permission}`,
        ),
      action,
    );
    return readPath(answer, "permissions", permission).havePermission === true;
  } catch (error) {
    if (isRefusal(error, 404)) {
      return false;
    }
    throw error;
  }
}
