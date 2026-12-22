import { createForgeResolver } from "@/api/resolvers";
import { createApp } from "@/app";
import { loadConfig } from "@/config";
import { createAtlassianAdapters } from "@/infrastructure/atlassianAdapters";
import { createLogger } from "@/lib/logger";

const app = createApp(createAtlassianAdapters(), createLogger(loadConfig().logLevel));

/** The functions Forge calls. `manifest.yml` names every one of them. */
export const resolver = createForgeResolver(app.resolvers);
export const getPanelStatus = app.getPanelStatus;
export const checkIssue = app.actions.checkIssue;
export const checkDiff = app.actions.checkDiff;
export const findAdrs = app.actions.findAdrs;
export const waiveFinding = app.actions.waiveFinding;
