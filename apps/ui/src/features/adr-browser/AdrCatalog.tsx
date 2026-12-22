import { getPagePath, type AdrContract, type AdrCatalog as Catalog } from "@contextguard/core";
import { useState } from "react";

import { AdrGuide, AdrLink, AdrRule, AppLink } from "@/components/Adr";
import { ConfluenceNotConnected } from "@/components/Report";
import { Problem, Waiting } from "@/components/Status";

import type { AdrCatalogState } from "./useAdrCatalog";

/** A short list is quicker to read than to search. */
const SEARCH_FROM = 8;

/** Every decision ContextGuard found in Confluence, with the rule it reads from each. */
export function AdrCatalog({ catalog, error, isBusy, refresh }: AdrCatalogState) {
  return (
    <section className="section" aria-labelledby="decisions-title">
      <header className="section__header">
        <h2 id="decisions-title">Decisions</h2>
        <button className="button" type="button" disabled={isBusy} onClick={() => void refresh()}>
          {isBusy ? "Reading…" : "Read again"}
        </button>
      </header>
      {error !== null && <Problem message={error} />}
      {catalog === undefined && error === null && (
        <Waiting>Reading your decisions from Confluence…</Waiting>
      )}
      {catalog?.isConnected === false && <ConfluenceNotConnected />}
      {catalog?.isConnected === true && <Decisions catalog={catalog} />}
      <details>
        <summary>How to write a decision that ContextGuard can check</summary>
        <AdrGuide />
      </details>
    </section>
  );
}

function Decisions({ catalog: { adrs, unreadable } }: { readonly catalog: Catalog }) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const matches = adrs.filter((adr) => describeWords(adr).includes(words));
  if (adrs.length + unreadable.length === 0) {
    return (
      <p className="notice">
        No decisions yet. Add the label <code>adr</code> to a Confluence page, or add practice data
        to see how it works.
      </p>
    );
  }
  return (
    <>
      {unreadable.length > 0 && (
        <div className="to-fix">
          <h3>Pages to fix</h3>
          <p>These pages have the label adr, but ContextGuard cannot check them yet.</p>
          <ul>
            {unreadable.map(({ pageId, title, reason }) => (
              <li key={pageId}>
                <AppLink to={getPagePath(pageId)}>{title}</AppLink>: {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {adrs.length >= SEARCH_FROM && (
        <label className="field">
          Find a decision
          <input
            type="search"
            value={query}
            placeholder="A word, a path or a package"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      <ul className="decisions">
        {matches.map((adr) => (
          <li key={adr.pageId}>
            <h3>
              <AdrLink adr={adr} />
            </h3>
            <AdrRule adr={adr} />
            {adr.owner !== undefined && <p className="hint">Owner: {adr.owner}</p>}
          </li>
        ))}
      </ul>
      {matches.length === 0 && adrs.length > 0 && (
        <p className="notice">No decision mentions “{query.trim()}”.</p>
      )}
    </>
  );
}

function describeWords(adr: AdrContract): string {
  return [
    adr.id,
    adr.title,
    adr.status,
    adr.owner ?? "",
    ...adr.pathScopes,
    ...adr.forbiddenImports,
    ...adr.forbiddenCode,
    ...adr.approvedImports,
  ]
    .join("\n")
    .toLowerCase();
}
