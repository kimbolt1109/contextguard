import { createHash } from "node:crypto";

import type { PracticeData, Waiver, WaiverStorePort } from "@contextguard/core";
import { kvs, WhereConditions } from "@forge/kvs";

import type { PracticeRecordPort } from "@/domain/practiceData";

const PRACTICE_DATA_KEY = "practice-data";
const PAGE_SIZE = 100;

/** One entry per waiver, so two people deciding at the same moment cannot undo each other. */
export function createWaiverStore(): WaiverStorePort {
  return {
    listWaivers: async (issueKey) => {
      const waivers: Waiver[] = [];
      let cursor: string | undefined;
      do {
        const query = kvs
          .query()
          .where("key", WhereConditions.beginsWith(waiverPrefix(issueKey)))
          .limit(PAGE_SIZE);
        const page = await (cursor === undefined ? query : query.cursor(cursor)).getMany<Waiver>();
        waivers.push(...page.results.map(({ value }) => value));
        cursor = page.nextCursor;
      } while (cursor !== undefined);
      return waivers;
    },
    saveWaiver: (issueKey, waiver) => kvs.set(waiverKey(issueKey, waiver.findingKey), waiver),
    removeWaiver: (issueKey, findingKey) => kvs.delete(waiverKey(issueKey, findingKey)),
  };
}

export function createPracticeRecord(): PracticeRecordPort {
  return {
    load: async () => (await kvs.get<PracticeData>(PRACTICE_DATA_KEY)) ?? null,
    save: (data) => kvs.set(PRACTICE_DATA_KEY, data),
    clear: () => kvs.delete(PRACTICE_DATA_KEY),
  };
}

function waiverPrefix(issueKey: string): string {
  return `waiver:${issueKey}:`;
}

/** Finding keys hold paths and code, which storage keys may not contain. */
function waiverKey(issueKey: string, findingKey: string): string {
  const digest = createHash("sha256").update(findingKey).digest("hex").slice(0, 32);
  return `${waiverPrefix(issueKey)}${digest}`;
}
