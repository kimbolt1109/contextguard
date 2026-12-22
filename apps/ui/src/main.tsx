import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import type { Bridge } from "@/lib/bridge";

import { App } from "./App";
import "./app.css";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("Root element #root not found in index.html");
}

const root = createRoot(rootElement);
const show = (content: ReactNode): void => root.render(<StrictMode>{content}</StrictMode>);

connect().then(
  (bridge) => show(<App bridge={bridge} />),
  (error: unknown) =>
    show(<p className="notice">{error instanceof Error ? error.message : String(error)}</p>),
);

/** Loads `@forge/bridge` only inside Atlassian, because importing it anywhere else throws. */
async function connect(): Promise<Bridge> {
  if ("__bridge" in globalThis) {
    const { createForgeBridge } = await import("@/lib/forgeBridge");
    return createForgeBridge();
  }
  if (import.meta.env.DEV) {
    const { createPreviewBridge } = await import("@/lib/previewBridge");
    return createPreviewBridge();
  }
  throw new Error(
    "ContextGuard works inside Atlassian. Open it from a Jira issue, from Apps in Jira, or from a Confluence page.",
  );
}
