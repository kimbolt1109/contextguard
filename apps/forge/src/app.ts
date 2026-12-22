import { describePanelStatus, type PanelStatus } from "@/api/panelStatus";
import { readIssueKey } from "@/api/payload";
import { toReply } from "@/api/reply";
import { createResolverHandlers, type ResolverHandlers } from "@/api/resolvers";
import { createActionHandlers, type ActionHandlers } from "@/api/rovoActions";
import type { AppPorts } from "@/domain/appPorts";
import { createGuardianService } from "@/domain/guardianService";
import { createPracticeDataService } from "@/domain/practiceData";
import { readPath } from "@/lib/json";
import type { Logger } from "@/lib/logger";

export interface App {
  readonly resolvers: ResolverHandlers;
  readonly actions: ActionHandlers;
  /** Answers Jira's question for the label next to the panel's title. */
  readonly getPanelStatus: (payload: unknown) => Promise<PanelStatus>;
}

/** Puts the app together. `index.ts` gives it a real site, `local.ts` one in memory. */
export function createApp(ports: AppPorts, logger: Logger): App {
  const guardian = createGuardianService({
    ...ports,
    clock: { nowIso: () => new Date().toISOString() },
  });
  const practiceData = createPracticeDataService(ports.practiceWorkspace, ports.practiceRecords);

  return {
    resolvers: createResolverHandlers(guardian, practiceData, logger),
    actions: createActionHandlers(guardian, () => ports.getSiteUrl(), logger),
    getPanelStatus: async (payload) =>
      describePanelStatus(
        await toReply(logger, "getPanelStatus", () =>
          guardian.checkIssue(readIssueKey(readPath(payload, "extension", "issue"), "key")),
        ),
      ),
  };
}
