import {
  InvalidAdrContractError,
  isSameAdr,
  parseAdrDocument,
  readAdrId,
  type AdrCatalog,
  type AdrContract,
  type AdrPage,
  type UnreadableAdr,
} from "@contextguard/core";

export const DISCONNECTED_CATALOG: AdrCatalog = { isConnected: false, adrs: [], unreadable: [] };

/**
 * Reads every page on its own, so one page with a mistake never hides the others. When two
 * pages share a number the first one keeps it, which is why the pages come oldest first.
 */
export function buildCatalog(pages: readonly AdrPage[]): AdrCatalog {
  const adrs: AdrContract[] = [];
  const unreadable: UnreadableAdr[] = [];
  for (const page of pages) {
    try {
      const adr = readAdrPage(page);
      const owner = adrs.find((candidate) => isSameAdr(candidate.id, adr.id));
      if (owner !== undefined) {
        throw new InvalidAdrContractError(
          `"${owner.title}" already uses ${owner.id}. Give one of the two pages another number.`,
        );
      }
      adrs.push(adr);
    } catch (error) {
      if (!(error instanceof InvalidAdrContractError)) {
        throw error;
      }
      unreadable.push({ pageId: page.pageId, title: page.title, reason: error.message });
    }
  }
  return { isConnected: true, adrs, unreadable };
}

function readAdrPage(page: AdrPage): AdrContract {
  const id = readAdrId(page.title);
  if (id === undefined) {
    throw new InvalidAdrContractError(
      'Put the ADR number in the page title, such as "ADR-12: One HTTP client".',
    );
  }
  return parseAdrDocument(
    { format: "adf", content: page.body },
    { id, pageId: page.pageId, version: page.version, title: page.title },
  );
}
