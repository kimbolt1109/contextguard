import { InvalidInputError, type AdfNode, type PracticeTarget } from "@contextguard/core";
import api, { route, type APIResponse } from "@forge/api";

import type { PracticeWorkspacePort } from "@/domain/practiceData";
import { asList, asObject, asText } from "@/lib/json";

import { isRefusal, readJson } from "./atlassianResponse";

type Identity = ReturnType<typeof api.asApp> | ReturnType<typeof api.asUser>;

const PREFERRED_ISSUE_TYPES = ["Task", "Story"];
/** Product Discovery is missing on purpose. Its issues show no app panels, so nobody would see the check. */
const PROJECT_TYPES = ["software", "business", "service_desk"];
const JSON_HEADERS = { Accept: "application/json", "Content-Type": "application/json" };

export function createPracticeWorkspace(): PracticeWorkspacePort {
  return {
    listProjects: async () => {
      const answer = await readJson(
        api
          .asUser()
          .requestJira(
            route`/rest/api/3/project/search?action=create&typeKey=software,business,service_desk&orderBy=name&maxResults=100`,
          ),
        "list your Jira projects",
      );
      return readTargets(softwareFirst(asList(asObject(answer).values)));
    },

    listSpaces: async () => {
      const answer = await readJson(
        api.asUser().requestConfluence(route`/wiki/api/v2/spaces?status=current&limit=250`),
        "list your Confluence spaces",
      );
      return readTargets(asObject(answer).results);
    },

    createAdrPage: async (spaceId, title, body) => {
      const page = await readJson(
        api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            spaceId,
            status: "current",
            title,
            body: { representation: "atlas_doc_format", value: JSON.stringify(body) },
          }),
        }),
        `create the page "${title}"`,
      );
      return { id: asText(asObject(page).id) };
    },

    labelAdrPage: async (pageId) => {
      await readJson(
        api.asUser().requestConfluence(route`/wiki/rest/api/content/${pageId}/label`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify([{ prefix: "global", name: "adr" }]),
        }),
        "label a practice page",
      );
    },

    createIssue: async (projectId, summary, description) => {
      const issue = await readJson(
        api.asUser().requestJira(route`/rest/api/3/issue`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify(await describeNewIssue(projectId, summary, description)),
        }),
        `create the issue "${summary}"`,
      );
      const { id, key } = asObject(issue);
      return { id: asText(id), key: asText(key) };
    },

    deletePage: (pageId) =>
      deleteAsAppOrUser(
        (identity) =>
          identity.requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { method: "DELETE" }),
        "remove a practice page",
      ),

    deleteIssue: (issueId) =>
      deleteAsAppOrUser(
        (identity) =>
          identity.requestJira(route`/rest/api/3/issue/${issueId}`, { method: "DELETE" }),
        "remove a practice issue",
      ),
  };
}

async function describeNewIssue(
  projectId: string,
  summary: string,
  description: AdfNode,
): Promise<object> {
  return {
    fields: {
      project: { id: projectId },
      issuetype: { id: await findIssueType(projectId) },
      summary,
      description,
    },
  };
}

async function findIssueType(projectId: string): Promise<string> {
  const answer = await readJson(
    api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectId}/issuetypes`),
    "read what this project can hold",
  );
  // Names are translated on a site in another language, but levels are not. An epic has level 1.
  const types = asList(asObject(answer).issueTypes)
    .map(asObject)
    .filter((type) => type.subtask !== true && (type.hierarchyLevel ?? 0) === 0);
  const type =
    PREFERRED_ISSUE_TYPES.map((name) => types.find((candidate) => candidate.name === name)).find(
      (candidate) => candidate !== undefined,
    ) ?? types[0];
  if (type === undefined) {
    throw new InvalidInputError("You cannot create issues in that project. Choose another one.");
  }
  return asText(type.id);
}

/** The list opens with its first entry, so that should be a project with code. */
function softwareFirst(projects: readonly unknown[]): unknown[] {
  const rank = (project: unknown): number =>
    PROJECT_TYPES.indexOf(String(asObject(project).projectTypeKey));
  return [...projects].sort((one, other) => rank(one) - rank(other));
}

function readTargets(values: unknown): PracticeTarget[] {
  return asList(values)
    .map(asObject)
    .map(({ id, key, name }) => ({ id: asText(id), key: asText(key), name: asText(name) }));
}

/** Whoever removes practice data may not own it, so the app tries first. Gone is good. */
async function deleteAsAppOrUser(
  request: (identity: Identity) => Promise<APIResponse>,
  action: string,
): Promise<void> {
  try {
    await readJson(request(api.asApp()), action);
  } catch (error) {
    if (!isRefusal(error, 401, 403, 404)) {
      throw error;
    }
    try {
      await readJson(request(api.asUser()), action);
    } catch (userError) {
      if (!isRefusal(userError, 404)) {
        throw userError;
      }
    }
  }
}
