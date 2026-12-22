import { describe, expect, it } from "vitest";

import { matchingCodeRules, matchingImportRules, readabilityOf, readImports } from "./imports";

describe("readImports", () => {
  it.each([
    ["a.ts", 'import axios from "axios";', ["axios"]],
    ["a.ts", 'import type { A } from "axios/types";', ["axios/types"]],
    ["a.ts", '} from "axios";', ["axios"]],
    ["a.ts", 'import "moment/locale/fr";', ["moment/locale/fr"]],
    ["a.ts", 'export * from "./money";', ["./money"]],
    ["a.js", 'const axios = require("axios");', ["axios"]],
    ["a.js", 'const load = () => import("axios");', ["axios"]],
    ["a.py", "import requests, httpx as h", ["requests", "httpx"]],
    ["a.py", "from requests.auth import HTTPBasicAuth", ["requests.auth"]],
    ["A.java", "import static com.acme.legacy.Http.*;", ["com.acme.legacy.Http"]],
    ["a.kt", "import com.acme.legacy.Http as Old", ["com.acme.legacy.Http"]],
    ["a.scala", "import com.acme.legacy.Http", ["com.acme.legacy.Http"]],
    ["a.groovy", "import com.acme.legacy.Http", ["com.acme.legacy.Http"]],
    ["a.go", '\t"net/http"', ["net/http"]],
    ["a.go", 'import log "github.com/sirupsen/logrus"', ["github.com/sirupsen/logrus"]],
    ["A.cs", "using Newtonsoft.Json;", ["Newtonsoft.Json"]],
    ["a.rb", "require 'net/http'", ["net/http"]],
    ["a.rs", "use reqwest::blocking::Client;", ["reqwest::blocking::Client"]],
    ["A.php", "use Legacy\\Http\\Client;", ["Legacy\\Http\\Client"]],
    ["a.swift", "import Alamofire", ["Alamofire"]],
    ["a.dart", "import 'package:http/http.dart' as http;", ["http/http.dart"]],
    ["a.cpp", "#include <curl/curl.h>", ["curl/curl.h"]],
    ["a.c", '#include "legacy/http.h"', ["legacy/http.h"]],
    ["Cart.vue", 'import axios from "axios";', ["axios"]],
    ["Cart.svelte", 'import axios from "axios";', ["axios"]],
    ["package.json", '    "axios": "^1.7.0",', ["axios"]],
    ["requirements.txt", "requests>=2.31", ["requests"]],
    ["go.mod", "\tgithub.com/pkg/errors v0.9.1", ["github.com/pkg/errors"]],
    ["Cargo.toml", 'reqwest = { version = "0.12" }', ["reqwest"]],
    ["Gemfile", 'gem "httparty", "~> 0.21"', ["httparty"]],
    ["pyproject.toml", '    "requests>=2.31",', ["requests"]],
    ["pom.xml", "    <artifactId>log4j</artifactId>", ["log4j"]],
    ["build.gradle.kts", 'implementation("com.acme:http:1.2")', ["com.acme:http"]],
    ["Shop.csproj", '<PackageReference Include="Dapper" Version="2.1" />', ["Dapper"]],
  ])("reads %s: %s", (file, line, expected) => {
    expect(readImports(file, line)).toEqual(expected);
  });

  it.each([
    ["a.ts", '// import axios from "axios";'],
    ["a.ts", " * axios used to live here"],
    ["a.ts", "const label = 'import axios';"],
    ["a.ts", 'const url = "https://example.test/axios";'],
    ["a.py", "# import requests"],
    ["a.py", 'message = "import requests"'],
    ["package.json", '    "start": "axios-server --port 80",'],
  ])("reads no import from %s: %s", (file, line) => {
    expect(readImports(file, line)).toEqual([]);
  });
});

describe("matchingImportRules", () => {
  it("matches a package and its subpaths, never a package with a similar name", () => {
    const rules = ["axios", "socket"];

    expect(matchingImportRules("a.ts", 'import a from "axios";', rules)).toEqual(["axios"]);
    expect(matchingImportRules("a.ts", 'import a from "axios/lib/x";', rules)).toEqual(["axios"]);
    expect(matchingImportRules("a.ts", 'import a from "axios-retry";', rules)).toEqual([]);
    expect(matchingImportRules("a.ts", 'import io from "socket.io";', rules)).toEqual([]);
  });

  it("uses the separator of each language", () => {
    expect(matchingImportRules("a.py", "from requests.auth import A", ["requests"])).toHaveLength(
      1,
    );
    expect(matchingImportRules("a.rs", "use reqwest::Client;", ["reqwest"])).toHaveLength(1);
    expect(matchingImportRules("A.java", "import com.acme.old.A;", ["com.acme.old"])).toHaveLength(
      1,
    );
  });

  it("treats node:http and http as the same module", () => {
    expect(matchingImportRules("a.ts", 'import h from "node:http";', ["http"])).toEqual(["http"]);
    expect(matchingImportRules("a.ts", 'import h from "http";', ["node:http"])).toHaveLength(1);
  });

  it("covers a whole npm scope with a wildcard", () => {
    expect(matchingImportRules("a.ts", 'import x from "@legacy/ui";', ["@legacy/*"])).toHaveLength(
      1,
    );
    expect(matchingImportRules("a.ts", 'import x from "@modern/ui";', ["@legacy/*"])).toEqual([]);
  });

  it("resolves relative imports, so an ADR can forbid a layer of the repository", () => {
    const line = 'import { db } from "../../infrastructure/db";';

    expect(matchingImportRules("src/ui/cart/Cart.tsx", line, ["src/infrastructure"])).toEqual([
      "src/infrastructure",
    ]);
    expect(matchingImportRules("src/ui/cart/Cart.tsx", line, ["src/domain"])).toEqual([]);
  });
});

describe("matchingCodeRules", () => {
  it("finds code as whole words and leaves comments and documents alone", () => {
    const rules = ["toFixed(", "eval("];

    expect(matchingCodeRules("a.ts", "return total.toFixed(2);", rules)).toEqual(["toFixed("]);
    expect(matchingCodeRules("a.ts", "retrieval(document);", rules)).toEqual([]);
    expect(matchingCodeRules("a.ts", "// never call eval(", rules)).toEqual([]);
    expect(matchingCodeRules("README.md", "Do not call eval(", rules)).toEqual([]);
  });

  it("still searches the code of a language whose imports it cannot read", () => {
    expect(matchingCodeRules("deploy.sh", "curl http://internal", ["http://"])).toEqual([
      "http://",
    ]);
  });
});

describe("readabilityOf", () => {
  it("separates code it can read, code it cannot, and files that are not code", () => {
    expect(readabilityOf("src/a.tsx")).toBe("readable");
    expect(readabilityOf("package.json")).toBe("readable");
    expect(readabilityOf("lib/a.ex")).toBe("unknown-language");
    expect(readabilityOf("Dockerfile")).toBe("unknown-language");
    expect(readabilityOf("docs/adr.md")).toBe("not-code");
  });
});
