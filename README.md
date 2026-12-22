# ContextGuard

ContextGuard checks the code changes on a Jira issue against the architecture decisions your team
keeps in Confluence. When a change breaks a decision, the issue shows the line, the decision and
the fix. A Rovo agent explains the result in chat, and coding agents can ask over MCP which
decisions apply before they write any code.

It is an Atlassian Forge app, made for
[Codegeist 2026](https://codegeist2026.devpost.com) in the category Apps for Software Teams, with
the bonus Best Agents.

[Watch the demo (2 minutes)](https://youtu.be/4vOYsaPMspQ) or
[install it on your site](https://developer.atlassian.com/console/install/cc54ca17-4713-4c84-a5d1-315ccddb8289?signature=AYABeFxMXuRLTCKiwhJ91DfXmvAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAACI%2Fx9qy35QgzcBd39EJMW3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI14gsSQzEqf058Lk1A6y0eawAaefHSg284CxOPDNjiYw8bnWNyyiEj7cXZBtCwkmh%2FLTZt84pGcyffn9qmUFUcTEU%3D&product=jira&product=confluence).

## Why

Teams write architecture decision records (ADRs) so that a choice is made once. After that it is up
to each reviewer to remember them all, and a coding agent has never read them.

ContextGuard lets the page do the work. Nobody writes the rules a second time: the app reads them
from headings on the page, and the next check follows every edit.

A language model never decides whether a change passes. Fixed rules do, so the same change always
gets the same answer. The agent explains that answer.

## Try it

1. [Install the app](https://developer.atlassian.com/console/install/cc54ca17-4713-4c84-a5d1-315ccddb8289?signature=AYABeFxMXuRLTCKiwhJ91DfXmvAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAACI%2Fx9qy35QgzcBd39EJMW3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI14gsSQzEqf058Lk1A6y0eawAaefHSg284CxOPDNjiYw8bnWNyyiEj7cXZBtCwkmh%2FLTZt84pGcyffn9qmUFUcTEU%3D&product=jira&product=confluence)
   on a site with Jira. Tick Confluence during the installation, because that is where the decisions
   live.
2. In Jira, open ContextGuard under **Apps**. Under "Practice data", choose a Jira project and a
   Confluence space. The app adds four example decisions and three example issues, each marked
   [Practice].
3. Open the issues and look for ContextGuard in the column on the right.

   | Issue                                 | Result       | Why                                                                                                                                             |
   | ------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
   | Retry failed card payments            | Blocked      | The change imports `axios`, which ADR-901 forbids, and rounds money with `toFixed(`, which ADR-902 forbids. The issue mentions neither of them. |
   | Show delivery dates on the order page | Review       | There is no code yet, but the issue cites ADR-903, which ADR-904 replaced.                                                                      |
   | Search uses the shared HTTP client    | No conflicts | The change follows ADR-901. The word axios in a comment does not count against it.                                                              |

4. Edit the page ADR-901 in Confluence and add `axios-retry` under "Forbidden imports". Choose
   **Check again** on the first issue, and it has one more finding.
5. Choose **Accept with a reason** on a finding. The reason goes on the issue as a comment that
   names you, and the result follows. **Undo** takes it back.
6. Open Rovo, choose the ContextGuard agent and ask "What do I change so that this issue passes?"
7. On an issue, choose ContextGuard as the **Assignee**. It starts to work on its own. Open its entry
   under "Agent sessions" to read what has to change.
8. **Remove practice data** deletes the pages and issues the app created, and nothing else.

## Write a decision it can check

Start the page title with a number, such as "ADR-12: One HTTP client". Add the label `adr`. Then
write the decision under these headings. The rest of the page is up to you.

| Heading           | What to write                                          | Example         |
| ----------------- | ------------------------------------------------------ | --------------- |
| Status            | Proposed, Accepted, Rejected, Deprecated or Superseded | `Accepted`      |
| Applies to        | Paths in the repository, one per bullet                | `services/**`   |
| Forbidden imports | Packages, one per bullet                               | `axios`         |
| Forbidden code    | Text nobody should add, one per bullet                 | `parseFloat(`   |
| Use instead       | What to import in their place                          | `@acme/http`    |
| Owner             | Who to ask                                             | `Platform team` |

- Only accepted decisions are enforced. An accepted decision needs at least "Status" and "Applies
  to".
- A replaced decision says so in its status: "Superseded by ADR-14".
- In a path, `**` stands for any folders, `*` and `?` stay inside one folder, and a plain folder
  name covers everything below it.
- A labelled page the app cannot read is listed under "Pages to fix" with the reason. The other
  decisions keep working.

## What it checks

| Finding                 | Result  | When                                                                                   |
| ----------------------- | ------- | -------------------------------------------------------------------------------------- |
| Forbidden import        | Blocked | An added line imports a package that a decision forbids for that path.                 |
| Forbidden code          | Blocked | An added line contains text that a decision forbids for that path.                     |
| Approved import dropped | Review  | A file stops importing what the decision asks for and starts importing something else. |
| Replaced decision cited | Review  | The issue cites a decision that a newer one replaced, and does not name the newer one. |

Comments in code never count. When no accepted decision covers a change, or the issue has no change
at all, the panel says that nothing was checked. It never shows that as a pass.

ContextGuard finds the changes in the issue itself:

- **Public pull requests** on GitHub or Bitbucket Cloud, linked in the description, a comment or
  the issue's links. The app reads them without an account.
- **Pasted diffs** in a code block. This works for private code, and before anything is pushed.

## The agent and MCP

| Action          | What it does                                                                | Rovo | MCP |
| --------------- | --------------------------------------------------------------------------- | ---- | --- |
| `check-issue`   | Checks an issue that the person asking may see                              | yes  | yes |
| `check-diff`    | Checks a diff before it is pushed                                           | yes  | yes |
| `find-adrs`     | Lists the decisions that govern a file, or that mention some words          | yes  | yes |
| `waive-finding` | Accepts one finding for a reason the person gives, and puts it on the issue | yes  | no  |

The inputs of an action are written by a language model, so they never decide who is asking. The
account comes from Atlassian. Accepting a finding needs permission to comment on the issue.

MCP tools are off until a site admin switches them on. In Atlassian Administration, open the site,
then **Connected apps** and **View app details** for ContextGuard. Under "Tools", choose **Enable
tools**. Then connect your agent. In Claude Code:

```sh
claude mcp add --transport http contextguard https://mcp.atlassian.com/forge/cc54ca17-4713-4c84-a5d1-315ccddb8289
claude mcp login contextguard
```

## Permissions and data

| Scope                                             | Used for                                                               |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| `read:jira-work`                                  | Read the issue, its comments and links, and who may comment on it      |
| `write:jira-work`                                 | Comment when a finding is accepted. Create and remove practice issues  |
| `search:confluence`, `read:page:confluence`       | Find and read the pages labelled `adr`                                 |
| `write:page:confluence`, `delete:page:confluence` | Create and remove practice pages                                       |
| `read:label:confluence`, `write:label:confluence` | See the `adr` label, and put it on practice pages                      |
| `read:space:confluence`                           | List the spaces that practice pages can go to                          |
| `storage:app`                                     | Remember accepted findings, and what practice data the app has created |

The app also reads public diffs from `github.com`, `patch-diff.githubusercontent.com` and
`api.bitbucket.org`. It sends them nothing but the address of the pull request.

For an accepted finding the app stores the decision, the forbidden package or text, the file path,
the reason and the time. It stores no code from your changes and no account ids: who accepted a
finding is only in the comment on the issue. See [PRIVACY.md](PRIVACY.md).

## Limits

- It reads imports in JavaScript, TypeScript, Python, Java, Kotlin, Scala, Groovy, Go, Rust, C#, C,
  C++, Ruby, PHP, Swift and Dart, also inside Vue and Svelte files, and packages in the common
  dependency files. Governed files in other languages are listed as not checked.
- It reads lines, not meaning. A forbidden library behind your own wrapper goes unnoticed.
- It does not stop a merge. It says on the issue what has to change.
- It reads the newest 100 comments, 10 changes for each issue, diffs up to 2 MB and up to 1,000
  decisions.
- Everyone who uses ContextGuard on a site sees the title and rules of every decision it can read.
- Anyone who can open the ContextGuard page in Jira can remove the practice data.

## Develop

You need Node 22.12 or newer and pnpm.

```sh
pnpm run setup    # install
pnpm run build    # the engine first, then the app and the screens
pnpm run lint     # ESLint, TypeScript and Prettier
pnpm run test     # Vitest in every package
```

To work on the screens without a site, run the app against a site in memory, and the screens next
to it:

```sh
pnpm run dev                            # http://127.0.0.1:3001
pnpm --filter @contextguard/ui dev      # prints the address of the screens
```

Open the screens with `?module=home`, `?module=issue-check&issue=SHOP-5` or
`?module=page-contract&page=20001`.

| Folder          | What is in it                                                                           |
| --------------- | --------------------------------------------------------------------------------------- |
| `packages/core` | The engine: reads decisions and diffs, applies the rules. No network, clock or model    |
| `apps/forge`    | The Forge app: manifest, Jira and Confluence access, the agent's actions, practice data |
| `apps/ui`       | The three screens: the issue panel, the ContextGuard page and the Confluence byline     |

`.env.example` lists the two settings, the port of the local server and the log level. The app has no
secrets.

## Deploy your own copy

```sh
pnpm run build
cd apps/forge
forge register      # writes your own app id into manifest.yml
forge lint
forge deploy
forge install       # choose Jira, and Confluence as well
```

## Decisions

- [001. Record architecture decisions](docs/adr/001-record-architecture-decisions.md)
- [002. Evaluate ADR drift deterministically](docs/adr/002-deterministic-adr-drift-engine.md),
  replaced by 005
- [003. app.rovo discovery metadata](docs/adr/003-app-rovo-metadata.md)
- [004. Upload one bundled file to Forge](docs/adr/004-one-bundled-file.md)
- [005. Read the rules from the decision page](docs/adr/005-rules-from-the-decision-page.md)

[MIT licence](LICENSE)
