import {
  countOf,
  getIssuePath,
  type PracticeData,
  type PracticeTarget,
  type PracticeTargets,
} from "@contextguard/core";
import { useCallback, useEffect, useState } from "react";

import { AppLink } from "@/components/Adr";
import { Problem, Waiting } from "@/components/Status";
import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

/** Example decisions and issues, for trying ContextGuard on a site that has none. */
export function PracticeDataCard({ onChange }: { readonly onChange: () => void }) {
  const bridge = useBridge();
  const { data: practice, error: loadError, run: runLoad } = useRequest<PracticeData | null>();
  const { error: changeError, isBusy, run: runChange } = useRequest<PracticeData | null>();
  const load = useCallback(() => runLoad(() => bridge.ask("getPracticeData")), [bridge, runLoad]);

  useEffect(() => void load(), [load]);

  /** A change that stops halfway leaves things behind, so look again whether it worked or not. */
  const change = async (send: () => Promise<PracticeData | null>): Promise<void> => {
    await runChange(send);
    await load();
    onChange();
  };

  return (
    <section className="section" aria-labelledby="practice-title">
      <h2 id="practice-title">Practice data</h2>
      {practice === undefined && loadError === null && (
        <Waiting>Looking for practice data…</Waiting>
      )}
      {loadError !== null && <Problem message={loadError} onRetry={() => void load()} />}
      {practice === null && (
        <AddPracticeData
          isBusy={isBusy}
          onAdd={(projectId, spaceId) =>
            void change(() => bridge.ask("addPracticeData", { projectId, spaceId }))
          }
        />
      )}
      {practice !== undefined && practice !== null && (
        <PracticeIssues
          practice={practice}
          isBusy={isBusy}
          onRemove={() => void change(() => bridge.ask("removePracticeData"))}
        />
      )}
      {changeError !== null && <Problem message={changeError} />}
    </section>
  );
}

function AddPracticeData({
  isBusy,
  onAdd,
}: {
  readonly isBusy: boolean;
  readonly onAdd: (projectId: string, spaceId: string) => void;
}) {
  const bridge = useBridge();
  const { data: targets, error, isBusy: isLoading, run } = useRequest<PracticeTargets>();
  return (
    <>
      <p>
        See ContextGuard at work without touching your own. This adds four example decisions to a
        Confluence space and three example issues to a Jira project. Each is marked [Practice], and
        one button removes them all.
      </p>
      {error !== null && <Problem message={error} />}
      {targets === undefined ? (
        <button
          className="button button--primary"
          type="button"
          disabled={isLoading}
          onClick={() => void run(() => bridge.ask("listPracticeTargets"))}
        >
          {isLoading ? "Loading your projects and spaces…" : "Choose where to add it"}
        </button>
      ) : targets.projects.length === 0 || targets.spaces.length === 0 ? (
        <Problem
          message={
            targets.projects.length === 0
              ? "There is no Jira project where you can create issues."
              : "There is no Confluence space that you can see."
          }
        />
      ) : (
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            const choice = new FormData(event.currentTarget);
            onAdd(String(choice.get("projectId")), String(choice.get("spaceId")));
          }}
        >
          <TargetField label="Jira project" name="projectId" targets={targets.projects} />
          <TargetField label="Confluence space" name="spaceId" targets={targets.spaces} />
          <div className="actions">
            <button className="button button--primary" type="submit" disabled={isBusy}>
              {isBusy ? "Adding four pages and three issues…" : "Add practice data"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function TargetField({
  label,
  name,
  targets,
}: {
  readonly label: string;
  readonly name: string;
  readonly targets: readonly PracticeTarget[];
}) {
  return (
    <label className="field">
      {label}
      <select name={name}>
        {targets.map((target) => (
          <option key={target.id} value={target.id}>
            {target.name} ({target.key})
          </option>
        ))}
      </select>
    </label>
  );
}

function PracticeIssues({
  practice: { pages, issues, isComplete },
  isBusy,
  onRemove,
}: {
  readonly practice: PracticeData;
  readonly isBusy: boolean;
  readonly onRemove: () => void;
}) {
  const [isSure, setIsSure] = useState(false);
  const remove = (
    <button className="button" type="button" disabled={isBusy} onClick={onRemove}>
      {isBusy ? "Deleting…" : "Delete them"}
    </button>
  );
  return (
    <>
      <p>
        {isComplete
          ? "Open an issue and look for ContextGuard in the column on the right."
          : "Adding stopped halfway. Remove what is there, then try again."}
      </p>
      <ul className="practice">
        {issues.map(({ id, key, title, lesson }) => (
          <li key={id}>
            <AppLink to={getIssuePath(key)}>{`${key}: ${title}`}</AppLink>
            <p>{lesson}</p>
          </li>
        ))}
      </ul>
      {isSure ? (
        <div className="form">
          <p>
            This deletes the {countOf(pages.length, "page")} and {countOf(issues.length, "issue")}{" "}
            that ContextGuard created, and nothing else.
          </p>
          <div className="actions">
            {remove}
            <button className="button" type="button" onClick={() => setIsSure(false)}>
              Keep them
            </button>
          </div>
        </div>
      ) : (
        <button className="button" type="button" onClick={() => setIsSure(true)}>
          Remove practice data
        </button>
      )}
    </>
  );
}
