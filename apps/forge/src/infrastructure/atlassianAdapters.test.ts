import { ProxyRequestError } from "@forge/api";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AppPorts } from "@/domain/appPorts";
import { createCodeBlock, createDocument, createHeading, createParagraph } from "@/lib/adfBuilder";

import { createAtlassianAdapters } from "./atlassianAdapters";

interface SentRequest {
  readonly identity: "app" | "user";
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

const atlassian = vi.hoisted(() => ({
  requests: [] as SentRequest[],
  answer: (() => new Error("no answer prepared")) as (request: SentRequest) => Response | Error,
  storage: new Map<string, unknown>(),
}));

vi.mock("@forge/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@forge/api")>();
  const createClient = (identity: SentRequest["identity"]) => {
    const send = async (route: { value: string }, init?: { method?: string; body?: string }) => {
      const request = {
        identity,
        method: init?.method ?? "GET",
        path: decodeURIComponent(route.value),
        body: init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown),
      };
      atlassian.requests.push(request);
      const answer = atlassian.answer(request);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    };
    return { requestJira: send, requestConfluence: send };
  };
  return {
    ...actual,
    default: { asApp: () => createClient("app"), asUser: () => createClient("user") },
  };
});

/** Behaves like Forge storage, but gives only two entries at a time. */
vi.mock("@forge/kvs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@forge/kvs")>();
  const createQuery = (prefix = "", start = 0): unknown => ({
    where: (_key: "key", condition: { values: string[] }) => createQuery(condition.values[0]),
    limit: () => createQuery(prefix, start),
    cursor: (cursor: string) => createQuery(prefix, Number(cursor)),
    getMany: async () => {
      const found = [...atlassian.storage].filter(([key]) => key.startsWith(prefix));
      const results = found.slice(start, start + 2).map(([key, value]) => ({ key, value }));
      return start + 2 < found.length ? { results, nextCursor: String(start + 2) } : { results };
    },
  });
  return {
    ...actual,
    kvs: {
      get: async (key: string) => atlassian.storage.get(key),
      set: async (key: string, value: unknown) => void atlassian.storage.set(key, value),
      delete: async (key: string) => void atlassian.storage.delete(key),
      query: () => createQuery(),
    },
  };
});

const ADR_BODY = createDocument(createHeading("Status"), createParagraph("Accepted"));
let ports: AppPorts;

beforeEach(() => {
  atlassian.requests.length = 0;
  atlassian.storage.clear();
  ports = createAtlassianAdapters();
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Answers by the first path that the request starts with. Anything else fails the test. */
function answerWith(answers: Record<string, Response | Error | (() => Response)>): void {
  atlassian.answer = ({ path }) => {
    const answer = Object.entries(answers).find(([start]) => path.startsWith(start))?.[1];
    if (answer === undefined) {
      throw new Error(`nothing prepared for ${path}`);
    }
    return typeof answer === "function" ? answer() : answer;
  };
}

function describePage(id: string, title: string, createdAt: string): object {
  return {
    id,
    title,
    createdAt,
    version: { number: 3 },
    body: { atlas_doc_format: { value: JSON.stringify(ADR_BODY) } },
  };
}

describe("ADR pages in Confluence", () => {
  const SEARCH = "/wiki/rest/api/content/search";
  const PAGES = "/wiki/api/v2/pages?";

  it("follows every page of search results and returns the pages oldest first", async () => {
    let searches = 0;
    answerWith({
      [SEARCH]: () => {
        searches += 1;
        return searches === 1
          ? json({
              results: [{ id: "11" }, { id: "12" }],
              _links: { next: "/rest/api/content/search?cql=x&limit=250&cursor=next%3Dpage" },
            })
          : json({ results: [{ id: "13" }], _links: {} });
      },
      [PAGES]: json({
        results: [
          describePage("13", "ADR-3: C", "2026-03-01T00:00:00Z"),
          describePage("11", "ADR-1: A", "2026-01-01T00:00:00Z"),
          describePage("99", "ADR-9: Z", "2026-02-01T00:00:00Z"),
        ],
      }),
    });

    const pages = await ports.adrPages.listAdrPages(["99", "11"]);

    expect(pages?.map(({ pageId }) => pageId)).toEqual(["11", "99", "13"]);
    expect(pages?.[0]).toEqual({ pageId: "11", title: "ADR-1: A", version: 3, body: ADR_BODY });
    const search = `${SEARCH}?cql=label = "adr" and type = page order by created asc&limit=250`;
    expect(atlassian.requests.map(({ identity, path }) => [identity, path])).toEqual([
      ["app", search],
      ["app", `${search}&cursor=next=page`],
      ["app", `${PAGES}id=11,12,13,99&status=current&body-format=atlas_doc_format&limit=100`],
    ]);
  });

  it("asks for no bodies when nothing is labelled, because no ids would mean every page", async () => {
    answerWith({ [SEARCH]: json({ results: [], _links: {} }) });

    expect(await ports.adrPages.listAdrPages([])).toEqual([]);
    expect(atlassian.requests).toHaveLength(1);
  });

  it.each([
    json({ message: "no access" }, 401),
    json({ message: "no access" }, 403),
    json({ message: "not installed" }, 404),
    new ProxyRequestError(403, "NOT_INSTALLED"),
  ])("says null when Confluence turns the app away (%#)", async (refusal) => {
    answerWith({ [SEARCH]: refusal });

    expect(await ports.adrPages.listAdrPages([])).toBeNull();
  });

  it("does not mistake a broken Confluence for one that is not connected", async () => {
    answerWith({ [SEARCH]: json({ message: "Search is being rebuilt." }, 503) });

    await expect(ports.adrPages.listAdrPages([])).rejects.toThrow(
      "Could not read the ADR pages. Search is being rebuilt.",
    );
  });

  it("reads whether one page carries the label", async () => {
    const page = describePage("11", "ADR-1: A", "2026-01-01T00:00:00Z");
    answerWith({
      "/wiki/api/v2/pages/11": json({ ...page, labels: { results: [{ name: "adr" }] } }),
      "/wiki/api/v2/pages/12": json({ ...page, labels: { results: [{ name: "draft" }] } }),
      "/wiki/api/v2/pages/13": json({ errors: [{ title: "Not Found" }] }, 404),
    });

    expect((await ports.adrPages.getPage("11")).hasAdrLabel).toBe(true);
    expect((await ports.adrPages.getPage("12")).hasAdrLabel).toBe(false);
    await expect(ports.adrPages.getPage("13")).rejects.toThrow("may not read this page");
  });
});

describe("issues in Jira", () => {
  const ISSUE = "/rest/api/3/issue/SHOP-1?";
  const COMMENTS = "/rest/api/3/issue/SHOP-1/comment";
  const LINKS = "/rest/api/3/issue/SHOP-1/remotelink";
  const DIFF = "diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n+x";
  const issue = {
    id: "10001",
    key: "SHOP-1",
    fields: {
      summary: "Checkout",
      description: createDocument(createParagraph("See ADR-1"), createCodeBlock(DIFF, "diff")),
    },
  };

  it("reads the description, the newest comments and the web links", async () => {
    answerWith({
      [ISSUE]: json(issue),
      [COMMENTS]: json({
        comments: [
          { body: createDocument(createParagraph("ContextGuard: @me accepted F-1.")) },
          { body: createDocument(createParagraph("Looks good")) },
        ],
      }),
      [LINKS]: json([{ object: { url: "https://github.com/acme/shop/pull/1" } }]),
    });

    const { key, summary, texts } = await ports.issues.getIssue("SHOP-1");

    expect([key, summary]).toEqual(["SHOP-1", "Checkout"]);
    expect(texts.map(({ place, text }) => [place, text.trim()])).toEqual([
      ["the description", "See ADR-1"],
      ["the description", DIFF],
      ["a comment", "Looks good"],
      ["the issue's links", "https://github.com/acme/shop/pull/1"],
    ]);
    expect(atlassian.requests.map(({ path }) => path)).toContain(
      `${COMMENTS}?orderBy=-created&maxResults=100`,
    );
  });

  it("does without web links when the site has them switched off", async () => {
    answerWith({
      [ISSUE]: json(issue),
      [COMMENTS]: json({ comments: [] }),
      [LINKS]: json({ errorMessages: ["Issue linking is disabled."] }, 403),
    });

    expect((await ports.issues.getIssue("SHOP-1")).texts.at(-1)?.text).toBe("");
  });

  it("says that an issue is missing or hidden", async () => {
    answerWith({ "/rest/api/3/issue/SHOP-1": () => json({ errorMessages: ["No issue"] }, 404) });

    await expect(ports.issues.getIssue("SHOP-1")).rejects.toThrow("SHOP-1 does not exist");
  });

  it("asks Jira what another account may do", async () => {
    answerWith({
      [ISSUE]: () => json(issue),
      "/rest/api/3/permissions/check": () =>
        json({ projectPermissions: [{ permission: "ADD_COMMENTS", issues: [10001] }] }),
    });

    expect(await ports.issues.hasPermission("SHOP-1", "them", "ADD_COMMENTS")).toBe(true);
    expect(await ports.issues.hasPermission("SHOP-1", "them", "BROWSE_PROJECTS")).toBe(false);
    expect(atlassian.requests[1]).toEqual({
      identity: "app",
      method: "POST",
      path: "/rest/api/3/permissions/check",
      body: {
        accountId: "them",
        projectPermissions: [{ issues: [10001], permissions: ["ADD_COMMENTS"] }],
      },
    });
  });

  it("asks as the person themselves when Jira will not tell the app about others", async () => {
    let isAllowed = true;
    answerWith({
      [ISSUE]: () => json(issue),
      "/rest/api/3/permissions/check": () => json({ errorMessages: ["Admins only"] }, 403),
      "/rest/api/3/mypermissions?issueKey=SHOP-1&permissions=BROWSE_PROJECTS": () =>
        json({ permissions: { BROWSE_PROJECTS: { havePermission: isAllowed } } }),
    });

    expect(await ports.issues.hasPermission("SHOP-1", "me", "BROWSE_PROJECTS")).toBe(true);
    expect(atlassian.requests.at(-1)?.identity).toBe("user");
    isAllowed = false;
    expect(await ports.issues.hasPermission("SHOP-1", "me", "BROWSE_PROJECTS")).toBe(false);
  });

  it("treats an issue that is not there as one nobody may use", async () => {
    answerWith({ [ISSUE]: json({ errorMessages: ["No issue"] }, 404) });

    expect(await ports.issues.hasPermission("SHOP-1", "me", "BROWSE_PROJECTS")).toBe(false);
  });

  it("comments as the app", async () => {
    answerWith({ [COMMENTS]: json({ id: "1" }, 201) });

    await ports.issues.addComment("SHOP-1", ADR_BODY);

    expect(atlassian.requests).toEqual([
      { identity: "app", method: "POST", path: COMMENTS, body: { body: ADR_BODY } },
    ]);
  });
});

describe("practice data on a real site", () => {
  it("creates a labelled page and an issue as the person who asked", async () => {
    answerWith({
      "/wiki/api/v2/pages": json({ id: "77" }),
      "/wiki/rest/api/content/77/label": json({ results: [] }),
      "/rest/api/3/issue/createmeta/10/issuetypes": json({
        issueTypes: [
          { id: "1", name: "Sub-task", subtask: true },
          { id: "2", name: "Bug", subtask: false },
          { id: "3", name: "Task", subtask: false },
        ],
      }),
      "/rest/api/3/issue": json({ id: "88", key: "SHOP-8" }, 201),
    });
    const { practiceWorkspace } = ports;

    expect(await practiceWorkspace.createAdrPage("5", "ADR-901", ADR_BODY)).toEqual({ id: "77" });
    await practiceWorkspace.labelAdrPage("77");
    expect(await practiceWorkspace.createIssue("10", "Pay", ADR_BODY)).toEqual({
      id: "88",
      key: "SHOP-8",
    });

    expect(atlassian.requests.every(({ identity }) => identity === "user")).toBe(true);
    expect(atlassian.requests.map(({ body }) => body).filter(Boolean)).toEqual([
      {
        spaceId: "5",
        status: "current",
        title: "ADR-901",
        body: { representation: "atlas_doc_format", value: JSON.stringify(ADR_BODY) },
      },
      [{ prefix: "global", name: "adr" }],
      {
        fields: {
          project: { id: "10" },
          issuetype: { id: "3" },
          summary: "Pay",
          description: ADR_BODY,
        },
      },
    ]);
  });

  it("creates an ordinary issue, not an epic, on a site in another language", async () => {
    answerWith({
      "/rest/api/3/issue/createmeta/10/issuetypes": json({
        issueTypes: [
          { id: "1", name: "에픽", subtask: false, hierarchyLevel: 1 },
          { id: "2", name: "작업", subtask: false, hierarchyLevel: 0 },
        ],
      }),
      "/rest/api/3/issue": json({ id: "88", key: "SHOP-8" }, 201),
    });

    await ports.practiceWorkspace.createIssue("10", "Pay", ADR_BODY);

    expect(atlassian.requests.at(-1)?.body).toMatchObject({ fields: { issuetype: { id: "2" } } });
  });

  it("offers only projects where the person can create issues", async () => {
    answerWith({
      "/rest/api/3/project/search?action=create": json({
        values: [{ id: "10", key: "SHOP", name: "Shop", style: "next-gen" }],
      }),
      "/wiki/api/v2/spaces": json({ results: [{ id: "5", key: "ARCH", name: "Architecture" }] }),
    });

    expect(await ports.practiceWorkspace.listProjects()).toEqual([
      { id: "10", key: "SHOP", name: "Shop" },
    ]);
    expect(await ports.practiceWorkspace.listSpaces()).toEqual([
      { id: "5", key: "ARCH", name: "Architecture" },
    ]);
  });

  it("offers software projects first, and only the kinds of projects that show the panel", async () => {
    answerWith({
      "/rest/api/3/project/search": json({
        values: [
          { id: "1", key: "LEGAL", name: "Legal desk", projectTypeKey: "service_desk" },
          { id: "2", key: "ADS", name: "Marketing", projectTypeKey: "business" },
          { id: "3", key: "SHOP", name: "Shop", projectTypeKey: "software" },
          { id: "4", key: "WEB", name: "Website", projectTypeKey: "software" },
        ],
      }),
    });

    const projects = await ports.practiceWorkspace.listProjects();

    expect(projects.map(({ key }) => key)).toEqual(["SHOP", "WEB", "ADS", "LEGAL"]);
    expect(atlassian.requests.at(-1)?.path).toContain("typeKey=software,business,service_desk");
  });

  it("repeats what Confluence said when it refuses a page", async () => {
    answerWith({
      "/wiki/api/v2/pages": json({ errors: [{ title: "A page with this title exists" }] }, 400),
    });

    await expect(ports.practiceWorkspace.createAdrPage("5", "ADR-901", ADR_BODY)).rejects.toThrow(
      'Could not create the page "ADR-901". A page with this title exists',
    );
  });

  it("removes as the app, then as the person, and is content when it is already gone", async () => {
    const statuses = [204, 403, 204, 404, 404, 500];
    atlassian.answer = () => new Response(null, { status: statuses.shift() ?? 418 });
    const identities = (): string[] => atlassian.requests.splice(0).map(({ identity }) => identity);

    await ports.practiceWorkspace.deletePage("77");
    expect(identities()).toEqual(["app"]);
    await ports.practiceWorkspace.deleteIssue("88");
    expect(identities()).toEqual(["app", "user"]);
    await ports.practiceWorkspace.deletePage("78");
    expect(identities()).toEqual(["app", "user"]);
    await expect(ports.practiceWorkspace.deletePage("79")).rejects.toThrow("status 500");
  });
});

describe("app storage", () => {
  it("keeps the waivers of each issue apart and reads all of them", async () => {
    const createWaiver = (findingKey: string) => ({
      findingKey,
      reason: "Agreed with the team",
      createdAtIso: "2026-12-22T09:00:00.000Z",
    });
    const keys = ["12|FORBIDDEN_IMPORT|axios|services/a b.ts", "b", "c", "d", "e"];
    for (const key of keys) {
      await ports.waivers.saveWaiver("SHOP-1", createWaiver(key));
    }
    await ports.waivers.saveWaiver("SHOP-12", createWaiver("other issue"));

    const waivers = await ports.waivers.listWaivers("SHOP-1");
    expect(waivers.map(({ findingKey }) => findingKey)).toEqual(keys);
    expect([...atlassian.storage.keys()].every((key) => /^[\w:.\-#]+$/u.test(key))).toBe(true);

    await ports.waivers.removeWaiver("SHOP-1", "c");
    expect(await ports.waivers.listWaivers("SHOP-1")).toHaveLength(4);
    expect(await ports.waivers.listWaivers("SHOP-12")).toHaveLength(1);
  });

  it("remembers the practice data until it is cleared", async () => {
    const data = { pages: [{ id: "1", title: "ADR-901" }], issues: [], isComplete: false };

    expect(await ports.practiceRecords.load()).toBeNull();
    await ports.practiceRecords.save(data);
    expect(await ports.practiceRecords.load()).toEqual(data);
    await ports.practiceRecords.clear();
    expect(await ports.practiceRecords.load()).toBeNull();
  });
});

describe("the site itself", () => {
  it("gives its address, so that answers can link to it", async () => {
    answerWith({ "/rest/api/3/serverInfo": json({ baseUrl: "https://shop.invalid" }) });

    expect(await ports.getSiteUrl()).toBe("https://shop.invalid");
  });
});
