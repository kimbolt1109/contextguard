import type { DiffCheck as DiffCheckAnswer } from "@contextguard/core";
import { useState } from "react";

import { Report } from "@/components/Report";
import { Problem } from "@/components/Status";
import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

/** Checks a change before it is on any issue. */
export function DiffCheck() {
  const bridge = useBridge();
  const [diff, setDiff] = useState("");
  const { data: check, error, isBusy, run } = useRequest<DiffCheckAnswer>();
  return (
    <section className="section" aria-labelledby="diff-title">
      <h2 id="diff-title">Check a diff</h2>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => bridge.ask("checkDiff", { diff }));
        }}
      >
        <label className="field">
          Paste the output of git diff. ContextGuard does not store it.
          <textarea
            className="field__code"
            required
            rows={6}
            spellCheck={false}
            value={diff}
            onChange={(event) => setDiff(event.target.value)}
          />
        </label>
        <div className="actions">
          <button className="button button--primary" type="submit" disabled={isBusy}>
            {isBusy ? "Checking…" : "Check diff"}
          </button>
        </div>
      </form>
      {error !== null && <Problem message={error} />}
      {error === null && check !== undefined && <Report check={check} />}
    </section>
  );
}
