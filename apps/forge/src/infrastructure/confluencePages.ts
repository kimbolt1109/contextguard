import {
  NotFoundError,
  SourceUnavailableError,
  type AdrPage,
  type AdrPagesPort,
} from "@contextguard/core";
import api, { route } from "@forge/api";

import { asList, asObject, asText, readPath } from "@/lib/json";

import { isRefusal, readJson } from "./atlassianResponse";

const ADR_LABEL = "adr";
const ADR_SEARCH = `label = "${ADR_LABEL}" and type = page order by created asc`;
const MAX_ADR_PAGES = 1000;
const SEARCH_PAGE_SIZE = 250;
const BODY_BATCH_SIZE = 100;
const READ_ADRS = "read the ADR pages";

interface DatedPage {
  readonly page: AdrPage;
  readonly createdAt: string;
}

export function createConfluencePages(): AdrPagesPort {
  return {
    listAdrPages: async (knownPageIds) => {
      const foundPageIds = await searchAdrPageIds();
      if (foundPageIds === null) {
        return null;
      }
      const pageIds = [...new Set([...foundPageIds, ...knownPageIds])];
      const batches: string[][] = [];
      for (let start = 0; start < pageIds.length; start += BODY_BATCH_SIZE) {
        batches.push(pageIds.slice(start, start + BODY_BATCH_SIZE));
      }
      const pages = (await Promise.all(batches.map(loadPages))).flat();
      return pages
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
        .map(({ page }) => page);
    },

    getPage: async (pageId) => {
      try {
        const answer = await readJson(
          api
            .asApp()
            .requestConfluence(
              route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format&include-labels=true`,
            ),
          "read this page",
        );
        const labels = asList(readPath(answer, "labels").results);
        return {
          page: readPage(answer).page,
          hasAdrLabel: labels.some((label) => asObject(label).name === ADR_LABEL),
        };
      } catch (error) {
        throw isRefusal(error, 403, 404)
          ? new NotFoundError(
              "ContextGuard may not read this page. It cannot see pages with restricted access.",
            )
          : error;
      }
    },
  };
}

/** Null when Confluence turns the app away, which is what happens before it is connected. */
async function searchAdrPageIds(): Promise<string[] | null> {
  const pageIds: string[] = [];
  let cursor: string | null = null;
  do {
    let answer: unknown;
    try {
      answer = await requestSearch(cursor);
    } catch (error) {
      if (isRefusal(error, 401, 403, 404)) {
        return null;
      }
      throw error;
    }
    pageIds.push(...asList(asObject(answer).results).map((result) => asText(asObject(result).id)));
    if (pageIds.length > MAX_ADR_PAGES) {
      throw new SourceUnavailableError(
        `This site has more than ${String(MAX_ADR_PAGES)} pages labelled "${ADR_LABEL}", which is more than ContextGuard reads.`,
      );
    }
    cursor = readCursor(readPath(answer, "_links").next);
  } while (cursor !== null);
  return pageIds;
}

function requestSearch(cursor: string | null): Promise<unknown> {
  const limit = String(SEARCH_PAGE_SIZE);
  const confluence = api.asApp();
  return readJson(
    confluence.requestConfluence(
      cursor === null
        ? route`/wiki/rest/api/content/search?cql=${ADR_SEARCH}&limit=${limit}`
        : route`/wiki/rest/api/content/search?cql=${ADR_SEARCH}&limit=${limit}&cursor=${cursor}`,
    ),
    READ_ADRS,
  );
}

function readCursor(nextLink: unknown): string | null {
  const link = asText(nextLink);
  return link === "" ? null : new URL(link, "https://confluence").searchParams.get("cursor");
}

async function loadPages(pageIds: readonly string[]): Promise<DatedPage[]> {
  const answer = await readJson(
    api
      .asApp()
      .requestConfluence(
        route`/wiki/api/v2/pages?id=${pageIds.join(",")}&status=current&body-format=atlas_doc_format&limit=${String(BODY_BATCH_SIZE)}`,
      ),
    READ_ADRS,
  );
  return asList(asObject(answer).results).map(readPage);
}

function readPage(value: unknown): DatedPage {
  const { id, title, createdAt } = asObject(value);
  const version = readPath(value, "version").number;
  return {
    page: {
      pageId: asText(id),
      title: asText(title),
      version: typeof version === "number" ? version : 0,
      body: readBody(readPath(value, "body", "atlas_doc_format").value),
    },
    createdAt: asText(createdAt),
  };
}

/** Confluence sends the document as JSON inside a string. A page without one stays empty. */
function readBody(value: unknown): unknown {
  const text = asText(value);
  return text === "" ? null : (JSON.parse(text) as unknown);
}
