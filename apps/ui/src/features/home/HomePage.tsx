import { AgentButton } from "@/components/AgentButton";
import { AdrCatalog } from "@/features/adr-browser/AdrCatalog";
import { useAdrCatalog } from "@/features/adr-browser/useAdrCatalog";

import { DiffCheck } from "./DiffCheck";
import { PracticeDataCard } from "./PracticeDataCard";

/** ContextGuard's own page in Jira. */
export function HomePage() {
  const catalogState = useAdrCatalog();
  return (
    <main className="home">
      <header className="home__header">
        <h1>Your architecture decisions, checked on every issue</h1>
        <p>
          ContextGuard reads the decisions your team keeps in Confluence and checks the changes on
          each Jira issue against them. When a change breaks a decision, the issue shows the line,
          the decision and the fix.
        </p>
      </header>
      <AdrCatalog {...catalogState} />
      <div className="home__side">
        <PracticeDataCard onChange={() => void catalogState.refresh()} />
        <DiffCheck />
        <section className="section" aria-labelledby="agent-title">
          <h2 id="agent-title">Ask before you write code</h2>
          <p>
            The ContextGuard agent in Rovo tells you which decisions apply to a file, checks a diff
            and explains how to fix a finding.
          </p>
          <AgentButton question="Which decisions apply to services/checkout/client.ts?">
            Ask Rovo
          </AgentButton>
          <p>
            Coding agents can use the same tools over MCP. A site admin switches them on in
            Atlassian Administration, under Connected apps.
          </p>
        </section>
      </div>
    </main>
  );
}
