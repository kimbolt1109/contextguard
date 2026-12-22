# Privacy

ContextGuard is a Forge app, so it runs on Atlassian's servers. It has no server of its own, no
analytics and no advertising.

## What it reads

- The Jira issue you open or ask about: its text, comments and links, and whether you may comment on
  it.
- Confluence pages with the label `adr`, and the page on which you open ContextGuard.
- The names of your Jira projects and Confluence spaces, so that you can choose where the practice
  data goes.
- Public pull requests that an issue links to, from GitHub or Bitbucket Cloud.

## What it stores

It keeps two things in the storage Atlassian provides for the app:

- For each accepted finding: the issue key, the number of the decision, the forbidden package or
  text, the file path, the reason you typed and the time.
- A list of the practice pages and issues it created, so that it can remove exactly those.

It stores no account ids, no names and no code from your changes. The comment on the issue says who
accepted a finding. The reason is stored as you type it, so leave personal data out of it.

## Who receives data

- GitHub or Bitbucket receives the address of a public pull request when ContextGuard reads it.
- When you ask the Rovo agent, or a coding agent that you connected over MCP, that agent receives
  the answer: the findings, with file names and the lines they are about.
- The developer can see error messages in Atlassian's app logs. They name the request that failed
  and the error.

ContextGuard sends nothing to anyone else.

## How long it is kept

"Undo" deletes an accepted finding, and "Remove practice data" deletes the practice pages and
issues. When you uninstall the app, Atlassian deletes its storage as described in
[Atlassian's data lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/).

## Questions

Open an issue at <https://github.com/kimbolt1109/contextguard/issues>.
