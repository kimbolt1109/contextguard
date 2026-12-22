# 005. Read the rules from the decision page

Date: 2026-12-22
Status: accepted, replaces 002

## Context

Decision 002 made the check a pure function, and that was right. Around it, the first version would
not have held up on a real site:

- It matched text, so a comment that named `axios` counted as an import.
- The line numbers counted added lines. They were not the lines of the file.
- One page it could not read made the whole list of decisions fail.
- It took pull requests from an internal Jira address that Atlassian does not document.
- An accepted finding still left the result on "warn", and the name of the person who accepted it
  came from the request.
- By default it answered from invented data, whichever issue was open.

## Decision

1. **The check stays a pure function.** The same decisions, changes and accepted findings give the
   same report. No clock, network or model takes part.
2. **The page is the rule.** ContextGuard reads plain headings: Status, Applies to, Forbidden
   imports, Forbidden code, Use instead and Owner. Only accepted decisions are enforced.
3. **It reads code as code.** Each language has its own way to name an import. Comments never
   count, and a finding shows the line number of the new file.
4. **Not checked is never a pass.** A change outside every decision, a private pull request, an
   unknown language and a page that cannot be read each say so.
5. **Changes come from the issue.** Links to public pull requests are read without an account, and
   private code can be pasted as a diff. The app never holds a token for somebody's code.
6. **A person decides about exceptions.** Accepting covers one rule of one decision in one file, on
   one issue. It needs a reason and permission to comment, and it puts a comment on the issue. The
   finding stays visible. The person's account comes from Atlassian, never from the request.
7. **Practice data is real.** A button creates pages and issues that anyone can open, edit and
   check, and a second button removes exactly those. There is no mode that answers from invented
   data.

## Consequences

- The Jira panel, the Rovo agent, the MCP tools and the ContextGuard page show the same report.
- Teams that keep decisions in another form have to add the headings before anything is checked.
- The rules read lines, not meaning. A forbidden library behind a wrapper goes unnoticed.
- A private pull request needs one step more, because its diff has to be pasted.
