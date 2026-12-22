import { createLocalServer } from "@/api/localServer";
import { createApp } from "@/app";
import { loadConfig } from "@/config";
import { createFixtureAdapters } from "@/infrastructure/fixtureAdapters";
import { createPullRequestDiffs } from "@/infrastructure/pullRequests";
import { createLogger } from "@/lib/logger";

/** `pnpm dev`: the whole app against a site in memory. Forge never loads this file. */
const { port, logLevel } = loadConfig();
const logger = createLogger(logLevel);
const site = createFixtureAdapters({ loadDiff: createPullRequestDiffs(fetch).loadDiff });
const app = createApp(site.ports, logger);

void app.resolvers.addPracticeData({ payload: { projectId: "1", spaceId: "1" } });
createLocalServer(app, logger).listen(port, "127.0.0.1", () => {
  logger.info("ContextGuard runs against a site in memory", { port });
});
