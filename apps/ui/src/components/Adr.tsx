import { getPagePath, type AdrContract, type AdrReference } from "@contextguard/core";
import { Fragment, type ReactNode } from "react";

import { useBridge } from "@/lib/useBridge";

/** The headings ContextGuard reads, with what belongs under each. */
const GUIDE: readonly (readonly [heading: string, meaning: string, example: string])[] = [
  ["Status", "Proposed, Accepted, Rejected, Deprecated or Superseded", "Accepted"],
  ["Applies to", "Paths in the repository, one per bullet", "services/**"],
  ["Forbidden imports", "Packages, one per bullet", "axios"],
  ["Forbidden code", "Text nobody should add, one per bullet", "parseFloat("],
  ["Use instead", "What to import in their place", "@acme/http-client"],
  ["Owner", "Who to ask", "Platform team"],
];

/** A link that opens in a new tab. Inside the app's frame only the bridge can do that. */
export function AppLink({ to, children }: { readonly to: string; readonly children: ReactNode }) {
  const { siteUrl, open } = useBridge();
  return (
    <a
      href={new URL(to, siteUrl).href}
      onClick={(event) => {
        event.preventDefault();
        open(to);
      }}
    >
      {children}
    </a>
  );
}

export function AdrLink({ adr }: { readonly adr: Pick<AdrReference, "id" | "title" | "pageId"> }) {
  return <AppLink to={getPagePath(adr.pageId)}>{`${adr.id}: ${adr.title}`}</AppLink>;
}

/** The whole contract of a decision, in the words ContextGuard enforces. */
export function AdrRule({ adr }: { readonly adr: AdrContract }) {
  const { status, supersededBy, pathScopes, forbiddenImports, forbiddenCode, approvedImports } =
    adr;
  if (status === "Superseded") {
    return <p>Replaced by {supersededBy}. An issue that still cites this one gets a warning.</p>;
  }
  if (status !== "Accepted") {
    return <p>{status}, so ContextGuard does not check it.</p>;
  }

  const bans = [
    ...(forbiddenImports.length > 0
      ? [<Fragment key="imports">no imports of {listCodes(forbiddenImports, "or")}</Fragment>]
      : []),
    ...(forbiddenCode.length > 0
      ? [<Fragment key="code">no {listCodes(forbiddenCode, "or")} in new code</Fragment>]
      : []),
  ];
  const place = <>In {listCodes(pathScopes, "and")}: </>;
  if (bans.length === 0) {
    return approvedImports.length === 0 ? (
      <p>{place}no rule a machine can check. Issues that touch these files show this decision.</p>
    ) : (
      <p>
        {place}keep using {listCodes(approvedImports, "or")}.
      </p>
    );
  }
  return (
    <p>
      {place}
      {bans[0]}
      {bans.length > 1 && <>, and {bans[1]}</>}.
      {approvedImports.length > 0 && <> Use {listCodes(approvedImports, "or")} instead.</>}
    </p>
  );
}

export function AdrGuide() {
  return (
    <div className="guide">
      <ol>
        <li>
          Start the page title with a number, such as <code>ADR-12: One HTTP client</code>.
        </li>
        <li>
          Add the label <code>adr</code> to the page.
        </li>
        <li>Write the decision under these headings. The rest of the page is up to you.</li>
      </ol>
      <table>
        <thead>
          <tr>
            <th scope="col">Heading</th>
            <th scope="col">What to write</th>
            <th scope="col">Example</th>
          </tr>
        </thead>
        <tbody>
          {GUIDE.map(([heading, meaning, example]) => (
            <tr key={heading}>
              <th scope="row">{heading}</th>
              <td>{meaning}</td>
              <td>
                <code>{example}</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>An accepted decision needs at least “Status” and “Applies to”.</p>
    </div>
  );
}

function listCodes(values: readonly string[], word: "and" | "or"): ReactNode {
  return values.map((value, index) => (
    <Fragment key={value}>
      {index > 0 && (index === values.length - 1 ? ` ${word} ` : ", ")}
      <code>{value}</code>
    </Fragment>
  ));
}
