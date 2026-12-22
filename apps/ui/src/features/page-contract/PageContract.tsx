import type { PageContract as PageContractAnswer } from "@contextguard/core";
import { useCallback, useEffect } from "react";

import { AdrGuide, AdrRule } from "@/components/Adr";
import { Problem, Waiting } from "@/components/Status";
import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

/** Opens from the byline of a Confluence page, and shows what ContextGuard reads from it. */
export function PageContract() {
  const bridge = useBridge();
  const { data: page, error, run } = useRequest<PageContractAnswer>();
  const load = useCallback(() => run(() => bridge.ask("describePage")), [bridge, run]);

  useEffect(() => void load(), [load]);

  if (error !== null) {
    return <Problem message={error} onRetry={() => void load()} />;
  }
  return page === undefined ? (
    <Waiting>Reading this page…</Waiting>
  ) : (
    <main className="panel">{describePage(page)}</main>
  );
}

function describePage(page: PageContractAnswer) {
  switch (page.kind) {
    case "contract": {
      const { adr } = page;
      return (
        <>
          <h1>
            {adr.id}: {adr.title}
          </h1>
          <AdrRule adr={adr} />
          {adr.owner !== undefined && <p className="hint">Owner: {adr.owner}</p>}
          {adr.status === "Accepted" && (
            <p className="hint">
              ContextGuard checks this on every Jira issue with a pull request or a diff. When you
              edit the page, the next check follows the new text.
            </p>
          )}
        </>
      );
    }
    case "unreadable":
      return (
        <>
          <h1>ContextGuard cannot check this decision yet</h1>
          <p>{page.reason}</p>
          <AdrGuide />
        </>
      );
    case "unlabelled":
      return (
        <>
          <h1>ContextGuard does not check this page</h1>
          <p>If it holds an architecture decision, three steps turn it into one that is checked.</p>
          <AdrGuide />
        </>
      );
  }
}
