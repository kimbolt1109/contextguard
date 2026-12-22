import { describe, expect, it } from "vitest";

import { extractAdfSections, extractMarkdownSections } from "./adrDocument";
import {
  findAdrIds,
  isSameAdr,
  parseAdfAdr,
  parseAdrDocument,
  parseMarkdownAdr,
  readAdrId,
} from "./adrParser";
import { InvalidAdrContractError } from "./errors";

const META = {
  id: "ADR-002",
  pageId: "410002",
  owner: "arch-guild",
  version: 7,
};

const MARKDOWN_ADR = `# Use node:http for Forge egress

Status: Accepted
Owner: platform-team
PathScopes:
- apps/forge/src/infrastructure/**
- apps/forge/src/api/**
ForbiddenImports:
- axios
- node-fetch
RequiredPatterns:
- node:http
`;

function text(value: string): { type: string; text: string } {
  return { type: "text", text: value };
}

function heading(level: number, title: string): Record<string, unknown> {
  return { type: "heading", attrs: { level }, content: [text(title)] };
}

function paragraph(value: string): Record<string, unknown> {
  return { type: "paragraph", content: [text(value)] };
}

function bulletList(items: string[]): Record<string, unknown> {
  return {
    type: "bulletList",
    content: items.map((item) => ({
      type: "listItem",
      content: [paragraph(item)],
    })),
  };
}

function tableRow(...cells: Record<string, unknown>[][]): Record<string, unknown> {
  return {
    type: "tableRow",
    content: cells.map((blocks) => ({ type: "tableCell", content: blocks })),
  };
}

function adfDocument(): Record<string, unknown> {
  return {
    type: "doc",
    version: 1,
    content: [
      heading(1, "Use the @contextguard/core barrel"),
      heading(2, "Status"),
      paragraph("Accepted"),
      heading(2, "PathScopes"),
      bulletList(["apps/**", "packages/core/src/**"]),
      heading(2, "ForbiddenImports"),
      bulletList(["@contextguard/core/dist", "**/legacy/**"]),
      heading(2, "RequiredPatterns"),
      bulletList(["@contextguard/core"]),
      heading(2, "Owner"),
      paragraph("arch-guild"),
    ],
  };
}

describe("parseMarkdownAdr", () => {
  it("parses a Markdown ADR into a typed contract", () => {
    const contract = parseMarkdownAdr(MARKDOWN_ADR, META);

    expect(contract).toEqual({
      id: "ADR-002",
      title: "Use node:http for Forge egress",
      status: "Accepted",
      pathScopes: ["apps/forge/src/infrastructure/**", "apps/forge/src/api/**"],
      forbiddenImports: ["axios", "node-fetch"],
      forbiddenCode: [],
      approvedImports: ["node:http"],
      owner: "platform-team",
      pageId: "410002",
      version: 7,
    });
  });

  it("parses heading sections with bullet lists", () => {
    const markdown = `# Shared core barrel

## Status
Accepted

## PathScopes
- apps/**
- packages/core/src/**

## ForbiddenImports
- @contextguard/core/dist
`;

    const contract = parseMarkdownAdr(markdown, META);

    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/**", "packages/core/src/**"]);
    expect(contract.forbiddenImports).toEqual(["@contextguard/core/dist"]);
    expect(contract.approvedImports).toEqual([]);
  });

  it("normalizes a lowercase Status value", () => {
    const markdown = MARKDOWN_ADR.replace("Status: Accepted", "Status: accepted");

    expect(parseMarkdownAdr(markdown, META).status).toBe("Accepted");
  });

  it("parses comma-separated scope lists", () => {
    const markdown = `# ADR

Status: Proposed
PathScopes: apps/forge/**, apps/ui/**
`;

    expect(parseMarkdownAdr(markdown, META).pathScopes).toEqual(["apps/forge/**", "apps/ui/**"]);
  });

  it("keeps node:child_process as a ForbiddenImports value instead of starting a node section", () => {
    const markdown = `# Scheme value ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/forge/src/**

### ForbiddenImports
node:child_process, axios
`;

    expect(parseMarkdownAdr(markdown, META).forbiddenImports).toEqual([
      "node:child_process",
      "axios",
    ]);
  });

  it("keeps a URL line as a value of the current Markdown section", () => {
    const markdown = `# URL value ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/forge/src/**

## RequiredPatterns
https://example.com/policy
`;

    expect(parseMarkdownAdr(markdown, META).approvedImports).toEqual([
      "https://example.com/policy",
    ]);
  });

  it("does not leak a prose Deciders line into the preceding PathScopes list", () => {
    const markdown = `# Prose metadata ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/**
Deciders: Alice, Bob
Date: 2026-12-01
`;

    expect(parseMarkdownAdr(markdown, META).pathScopes).toEqual(["apps/**"]);
  });

  it("falls back to page metadata for the title and owner", () => {
    const markdown = `Status: Accepted
PathScopes:
- apps/**
`;

    const contract = parseMarkdownAdr(markdown, {
      ...META,
      title: "Page title fallback",
      owner: "page-owner",
    });

    expect(contract.title).toBe("Page title fallback");
    expect(contract.owner).toBe("page-owner");
  });
});

describe("parseAdfAdr", () => {
  it("parses a Confluence ADF document into a typed contract", () => {
    const contract = parseAdfAdr(adfDocument(), META);

    expect(contract.title).toBe("Use the @contextguard/core barrel");
    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/**", "packages/core/src/**"]);
    expect(contract.forbiddenImports).toEqual(["@contextguard/core/dist", "**/legacy/**"]);
    expect(contract.approvedImports).toEqual(["@contextguard/core"]);
    expect(contract.owner).toBe("arch-guild");
    expect(contract.pageId).toBe("410002");
    expect(contract.version).toBe(7);
  });

  it("carries the supersededBy replacement onto the contract", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Use Axios for outbound HTTP"),
        heading(2, "Status"),
        paragraph("Superseded"),
        heading(2, "SupersededBy"),
        paragraph("ADR-002"),
        heading(2, "PathScopes"),
        bulletList(["apps/forge/src/**"]),
      ],
    };

    const contract = parseAdfAdr(adr, { ...META, id: "ADR-003" });

    expect(contract.status).toBe("Superseded");
    expect(contract.supersededBy).toBe("ADR-002");
  });

  it("rejects a document that is not an ADF doc node", () => {
    expect(() => parseAdfAdr({ type: "paragraph" }, META)).toThrow(InvalidAdrContractError);
    expect(() => parseAdfAdr("not-adf", META)).toThrow(InvalidAdrContractError);
  });

  it("reads Key: value paragraphs as metadata sections", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Key value ADR"),
        paragraph("Status: Accepted"),
        paragraph("PathScopes: apps/forge/src/index.ts"),
        paragraph("Owner: arch-guild"),
      ],
    };

    const contract = parseAdfAdr(adr, META);

    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/forge/src/index.ts"]);
    expect(contract.owner).toBe("arch-guild");
  });

  it("reads a status lozenge as the Status value", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Status lozenge ADR"),
        heading(2, "Status"),
        { type: "paragraph", content: [{ type: "status", attrs: { text: "Accepted" } }] },
        heading(2, "PathScopes"),
        bulletList(["apps/**"]),
      ],
    };

    expect(parseAdfAdr(adr, META).status).toBe("Accepted");
  });

  it("splits a multi-line code block into separate PathScopes", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Code block ADR"),
        paragraph("Status: Accepted"),
        heading(2, "PathScopes"),
        {
          type: "codeBlock",
          content: [{ type: "text", text: "apps/forge/src/**\npackages/core/src/**" }],
        },
      ],
    };

    expect(parseAdfAdr(adr, META).pathScopes).toEqual([
      "apps/forge/src/**",
      "packages/core/src/**",
    ]);
  });

  it("reads metadata from a two-column Confluence table", () => {
    const cell = (value: string) => ({
      type: "tableCell",
      content: [paragraph(value)],
    });
    const row = (key: string, value: string) => ({
      type: "tableRow",
      content: [cell(key), cell(value)],
    });
    const adr = {
      type: "doc",
      content: [
        heading(1, "Table ADR"),
        {
          type: "table",
          content: [
            row("Status", "Accepted"),
            row("PathScopes", "apps/forge/**, packages/core/**"),
            row("Owner", "arch-guild"),
          ],
        },
      ],
    };

    const contract = parseAdfAdr(adr, META);

    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/forge/**", "packages/core/**"]);
    expect(contract.owner).toBe("arch-guild");
  });

  it("keeps node:child_process as a ForbiddenImports value instead of starting a node section", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Scheme value ADR"),
        heading(2, "Status"),
        paragraph("Accepted"),
        heading(2, "PathScopes"),
        bulletList(["apps/forge/src/**"]),
        heading(3, "ForbiddenImports"),
        paragraph("node:child_process, axios"),
        heading(2, "Owner"),
        paragraph("arch-guild"),
      ],
    };

    expect(parseAdfAdr(adr, META).forbiddenImports).toEqual(["node:child_process", "axios"]);
  });

  it("keeps a URL paragraph as a value of the current ADF section", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "URL value ADR"),
        heading(2, "Status"),
        paragraph("Accepted"),
        heading(2, "PathScopes"),
        bulletList(["apps/forge/src/**"]),
        heading(2, "RequiredPatterns"),
        paragraph("https://example.com/policy"),
        heading(2, "Owner"),
        paragraph("arch-guild"),
      ],
    };

    expect(parseAdfAdr(adr, META).approvedImports).toEqual(["https://example.com/policy"]);
  });

  it("does not leak a prose Deciders paragraph into the preceding PathScopes list", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Prose metadata ADR"),
        heading(2, "Status"),
        paragraph("Accepted"),
        heading(2, "PathScopes"),
        bulletList(["apps/**"]),
        paragraph("Deciders: Alice, Bob"),
        heading(2, "Owner"),
        paragraph("arch-guild"),
      ],
    };

    expect(parseAdfAdr(adr, META).pathScopes).toEqual(["apps/**"]);
  });

  it("splits a bullet list inside a table cell into separate path scopes", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Table list ADR"),
        {
          type: "table",
          content: [
            tableRow([paragraph("Status")], [paragraph("Accepted")]),
            tableRow([paragraph("PathScopes")], [bulletList(["apps/**", "packages/**"])]),
            tableRow([paragraph("Owner")], [paragraph("arch-guild")]),
          ],
        },
      ],
    };

    expect(parseAdfAdr(adr, META).pathScopes).toEqual(["apps/**", "packages/**"]);
  });

  it("does not leak a non-metadata table row into the preceding PathScopes row", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Table approver ADR"),
        {
          type: "table",
          content: [
            tableRow([paragraph("Status")], [paragraph("Accepted")]),
            tableRow([paragraph("PathScopes")], [paragraph("apps/**")]),
            tableRow([paragraph("Approver")], [paragraph("Bob")]),
            tableRow([paragraph("Owner")], [paragraph("arch-guild")]),
          ],
        },
      ],
    };

    const contract = parseAdfAdr(adr, META);

    expect(contract.pathScopes).toEqual(["apps/**"]);
    expect(contract.owner).toBe("arch-guild");
  });

  it("still appends a table row with an empty key cell to the preceding section", () => {
    const adr = {
      type: "doc",
      content: [
        heading(1, "Table continuation ADR"),
        {
          type: "table",
          content: [
            tableRow([paragraph("Status")], [paragraph("Accepted")]),
            tableRow([paragraph("PathScopes")], [paragraph("apps/**")]),
            tableRow([paragraph("")], [paragraph("packages/**")]),
            tableRow([paragraph("Owner")], [paragraph("arch-guild")]),
          ],
        },
      ],
    };

    expect(parseAdfAdr(adr, META).pathScopes).toEqual(["apps/**", "packages/**"]);
  });
});

describe("parseAdrDocument", () => {
  it("dispatches on the document format", () => {
    expect(parseAdrDocument({ format: "markdown", content: MARKDOWN_ADR }, META).id).toBe(
      "ADR-002",
    );
    expect(parseAdrDocument({ format: "adf", content: adfDocument() }, META).status).toBe(
      "Accepted",
    );
  });
});

describe("ADR contract validation", () => {
  it("rejects an ADR without a Status field", () => {
    const markdown = `# Missing status
PathScopes:
- apps/**
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(InvalidAdrContractError);
    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/Status/u);
  });

  it("rejects an ADR without a PathScopes field", () => {
    const markdown = `# Missing scopes
Status: Accepted
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(InvalidAdrContractError);
    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/Applies to/u);
  });

  it("rejects an ADR with an empty PathScopes list", () => {
    const markdown = `# Empty scopes
Status: Accepted
PathScopes:
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/Applies to/u);
  });

  it("rejects an unsupported Status value", () => {
    const markdown = `# Bad status
Status: Draft
PathScopes:
- apps/**
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/status "Draft" is not one of/u);
  });

  it("rejects a Superseded ADR with no replacement", () => {
    const markdown = `# Superseded without replacement
Status: Superseded
PathScopes:
- apps/**
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/Replaced by/u);
  });

  it("rejects an ADR document without any title", () => {
    const markdown = `Status: Accepted
PathScopes:
- apps/**
`;

    expect(() => parseMarkdownAdr(markdown, META)).toThrow(/title/u);
  });

  it("rejects a page version that is not a positive integer", () => {
    expect(() => parseMarkdownAdr(MARKDOWN_ADR, { ...META, version: 0 })).toThrow(/"ADR-002"/u);
  });

  it("rejects an empty Markdown document", () => {
    expect(() => parseMarkdownAdr("   ", META)).toThrow(InvalidAdrContractError);
  });
});

describe("section extraction", () => {
  it("keeps the Markdown H1 as the document title section", () => {
    const sections = extractMarkdownSections("# Title\nStatus: Accepted\n");

    expect(sections[0]).toEqual({ key: "DocumentTitle", values: ["Title"] });
    expect(sections[1]).toEqual({ key: "Status", values: ["Accepted"] });
  });

  it("collects ADF list items under their heading", () => {
    const sections = extractAdfSections(adfDocument(), META);
    const scopes = sections.find((section) => section.key === "PathScopes");

    expect(scopes?.values).toEqual(["apps/**", "packages/core/src/**"]);
  });

  it("ignores metadata keys and bullets inside a fenced example under a prose heading", () => {
    const markdown = `# Fenced example ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/**

## Example
\`\`\`yaml
PathScopes:
- apps/evil/**
ForbiddenImports:
- axios
\`\`\`
`;
    const contract = parseMarkdownAdr(markdown, META);

    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/**"]);
    expect(contract.forbiddenImports).toEqual([]);
  });

  it("ignores headings inside tilde fences and longer backtick fences", () => {
    const markdown = `# Fence tracking ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/**

## Notes
~~~markdown
## Status
Superseded
- apps/evil/**
~~~
\`\`\`\`markdown
\`\`\`
PathScopes:
- apps/also-evil/**
\`\`\`\`
`;
    const contract = parseMarkdownAdr(markdown, META);

    expect(contract.status).toBe("Accepted");
    expect(contract.pathScopes).toEqual(["apps/**"]);
  });

  it("reads values from a fenced block placed under a metadata heading", () => {
    const markdown = `# Fenced metadata ADR

Status: Accepted
Owner: arch-guild
PathScopes:
- apps/**

## RequiredPatterns
\`\`\`\n@contextguard/core\n- node:http\n\`\`\`
`;
    const contract = parseMarkdownAdr(markdown, META);

    expect(contract.approvedImports).toEqual(["@contextguard/core", "node:http"]);
  });
});

describe("ADR pages the way teams write them", () => {
  const PAGE = { id: "ADR-012", pageId: "1012", version: 3, title: "ADR-012: One HTTP client" };

  function code(value: string): Record<string, unknown> {
    return { type: "text", text: value, marks: [{ type: "code" }] };
  }

  it("reads plain headings, code marks and the explanations around them", () => {
    const page = {
      type: "doc",
      content: [
        heading(1, "Status"),
        paragraph("Accepted on 3 March 2026"),
        heading(1, "Context"),
        paragraph("Every team wrote its own retries."),
        heading(1, "Applies to"),
        paragraph("Every backend service:"),
        bulletList(["services/** (all of them)", "libs/net - the shared one"]),
        heading(1, "Forbidden imports"),
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    code("axios"),
                    text(" and "),
                    code("got"),
                    text(", which skip retries"),
                  ],
                },
              ],
            },
          ],
        },
        paragraph("Ask the platform team when in doubt."),
        heading(1, "Forbidden code"),
        bulletList(["toFixed(, while (true)"]),
        heading(1, "Use instead"),
        bulletList(["@acme/http"]),
      ],
    };

    expect(parseAdfAdr(page, PAGE)).toEqual({
      id: "ADR-012",
      title: "One HTTP client",
      status: "Accepted",
      pathScopes: ["services/**", "libs/net"],
      forbiddenImports: ["axios", "got"],
      forbiddenCode: ["toFixed(", "while (true)"],
      approvedImports: ["@acme/http"],
      pageId: "1012",
      version: 3,
    });
  });

  it("reads metadata from bullets, columns and panels", () => {
    const page = {
      type: "doc",
      content: [
        {
          type: "layoutSection",
          content: [
            {
              type: "layoutColumn",
              content: [bulletList(["Status: Approved", "Owner: Platform team"])],
            },
            {
              type: "layoutColumn",
              content: [
                { type: "panel", content: [heading(3, "Applies to"), bulletList(["services"])] },
              ],
            },
          ],
        },
      ],
    };

    expect(parseAdfAdr(page, PAGE)).toMatchObject({
      status: "Accepted",
      owner: "Platform team",
      pathScopes: ["services"],
    });
  });

  it("finds the replacement in the status line or in a link", () => {
    const inline = `Status: Superseded by ADR-31`;
    const linked = {
      type: "doc",
      content: [
        paragraph("Status: Superseded"),
        heading(2, "Replaced by"),
        {
          type: "paragraph",
          content: [
            {
              type: "inlineCard",
              attrs: { url: "https://acme.atlassian.net/wiki/spaces/E/pages/9/ADR-031+Fetch" },
            },
          ],
        },
      ],
    };

    expect(parseMarkdownAdr(inline, PAGE).supersededBy).toBe("ADR-31");
    expect(parseAdfAdr(linked, PAGE).supersededBy).toBe("ADR-031");
  });

  it("needs paths only from an ADR it would enforce", () => {
    expect(parseMarkdownAdr("Status: Rejected", PAGE).status).toBe("Rejected");
    expect(parseMarkdownAdr("Status: Proposed", PAGE).pathScopes).toEqual([]);
  });

  it("treats None and n/a as an empty list", () => {
    const page = "Status: Accepted\nApplies to: src\nForbidden imports: None\nUse instead: n/a";

    expect(parseMarkdownAdr(page, PAGE)).toMatchObject({
      forbiddenImports: [],
      approvedImports: [],
    });
  });

  it.each([
    ["Applies to: all backend services", /"all backend services" under "Applies to"/u],
    ["Applies to: src/`{a,b}`/**", /braces/u],
    ["Applies to: src\nForbidden imports: any HTTP client", /"any HTTP client" under "Forbidden/u],
  ])("explains what to change on a page it cannot enforce: %s", (body, message) => {
    expect(() => parseMarkdownAdr(`Status: Accepted\n${body}`, PAGE)).toThrow(message);
  });
});

describe("ADR ids", () => {
  it("reads ids from titles, sentences and links", () => {
    expect(readAdrId("adr 7 - Retry policy")).toBe("ADR-7");
    expect(readAdrId("Meeting notes")).toBeUndefined();
    expect(findAdrIds("Follows ADR-012 and adr-7, not ADR-012 alone or QUADR-9")).toEqual([
      "ADR-012",
      "ADR-7",
    ]);
  });

  it("treats ADR-7 and ADR-007 as the same decision", () => {
    expect(isSameAdr("ADR-7", "adr-007")).toBe(true);
    expect(isSameAdr("ADR-7", "ADR-70")).toBe(false);
  });
});
