import type { Finding, Verdict } from "@contextguard/core";
import { useState } from "react";

import { AgentButton } from "@/components/AgentButton";
import { Report } from "@/components/Report";
import { Problem, Waiting } from "@/components/Status";

import { useDriftReport } from "./useDriftReport";

const DATE = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

/** The panel on a Jira issue. */
export function DriftPanel() {
  const { check, error, isBusy, refresh, accept, withdraw } = useDriftReport();
  const [openFindingId, setOpenFindingId] = useState<string | null>(null);

  if (check === undefined) {
    return error === null ? (
      <Waiting>Checking this issue…</Waiting>
    ) : (
      <Problem message={error} onRetry={() => void refresh()} />
    );
  }

  const renderChoice = (finding: Finding) => {
    if (finding.waiver !== null) {
      return (
        <div className="accepted">
          <p>
            Accepted on {DATE.format(new Date(finding.waiver.createdAtIso))}: “
            {finding.waiver.reason}”
          </p>
          <button
            className="button"
            type="button"
            disabled={isBusy}
            onClick={() => void withdraw(finding.id)}
          >
            Undo
          </button>
        </div>
      );
    }
    if (openFindingId !== finding.id) {
      return (
        <button
          className="button"
          type="button"
          disabled={isBusy}
          onClick={() => setOpenFindingId(finding.id)}
        >
          Accept with a reason
        </button>
      );
    }
    return (
      <AcceptForm
        error={error}
        isBusy={isBusy}
        onCancel={() => setOpenFindingId(null)}
        onAccept={async (reason) => {
          if (await accept(finding.id, reason)) {
            setOpenFindingId(null);
          }
        }}
      />
    );
  };

  return (
    <main className="panel" aria-busy={isBusy}>
      <Report check={check} renderChoice={renderChoice} />
      {error !== null && openFindingId === null && <Problem message={error} />}
      <div className="actions">
        <button className="button" type="button" disabled={isBusy} onClick={() => void refresh()}>
          {isBusy ? "Checking…" : "Check again"}
        </button>
        {check.isConfluenceConnected && (
          <AgentButton question={suggestQuestion(check.issueKey, check.report.verdict)}>
            Ask Rovo
          </AgentButton>
        )}
      </div>
    </main>
  );
}

function AcceptForm({
  error,
  isBusy,
  onAccept,
  onCancel,
}: {
  readonly error: string | null;
  readonly isBusy: boolean;
  readonly onAccept: (reason: string) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        void onAccept(reason);
      }}
    >
      <label className="field">
        Why is this fine here?
        <textarea
          autoFocus
          required
          rows={3}
          minLength={10}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <p className="hint">Your name and this reason go on the issue as a comment.</p>
      {error !== null && <Problem message={error} />}
      <div className="actions">
        <button className="button button--primary" type="submit" disabled={isBusy}>
          Accept
        </button>
        <button className="button" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function suggestQuestion(issueKey: string, verdict: Verdict): string {
  switch (verdict) {
    case "BLOCK":
    case "WARN":
      return `What do I change so that ${issueKey} follows our architecture decisions?`;
    case "PASS":
      return `Which architecture decisions did you check ${issueKey} against?`;
    case "NOT_COVERED":
    case "NO_CHANGE":
      return `Which architecture decisions could matter for ${issueKey}?`;
  }
}
