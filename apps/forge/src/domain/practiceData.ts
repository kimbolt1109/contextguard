import {
  InvalidInputError,
  type AdfNode,
  type PracticeData,
  type PracticeTarget,
  type PracticeTargets,
} from "@contextguard/core";

import { PRACTICE_ISSUES, PRACTICE_PAGES } from "@/domain/practiceContent";

/** Creates things as the person who asked, so nobody can add what they could not add by hand. */
export interface PracticeWorkspacePort {
  listProjects(): Promise<PracticeTarget[]>;
  listSpaces(): Promise<PracticeTarget[]>;
  createAdrPage(spaceId: string, title: string, body: AdfNode): Promise<{ id: string }>;
  labelAdrPage(pageId: string): Promise<void>;
  createIssue(
    projectId: string,
    summary: string,
    description: AdfNode,
  ): Promise<{ id: string; key: string }>;
  deletePage(pageId: string): Promise<void>;
  deleteIssue(issueId: string): Promise<void>;
}

/** Remembers what was created, so that removing practice data can never touch real work. */
export interface PracticeRecordPort {
  load(): Promise<PracticeData | null>;
  save(data: PracticeData): Promise<void>;
  clear(): Promise<void>;
}

export interface PracticeDataService {
  get(): Promise<PracticeData | null>;
  listTargets(): Promise<PracticeTargets>;
  add(target: { projectId: string; spaceId: string }): Promise<PracticeData>;
  remove(): Promise<void>;
}

export function createPracticeDataService(
  workspace: PracticeWorkspacePort,
  records: PracticeRecordPort,
): PracticeDataService {
  return {
    get: () => records.load(),

    listTargets: async () => {
      const [projects, spaces] = await Promise.all([
        workspace.listProjects(),
        workspace.listSpaces(),
      ]);
      return { projects, spaces };
    },

    add: async ({ projectId, spaceId }) => {
      if ((await records.load()) !== null) {
        throw new InvalidInputError("There is practice data already. Remove it first.");
      }
      let data: PracticeData = { pages: [], issues: [], isComplete: false };
      const record = async (change: Partial<PracticeData>): Promise<void> => {
        data = { ...data, ...change };
        await records.save(data);
      };

      for (const { title, body } of PRACTICE_PAGES) {
        const { id } = await workspace.createAdrPage(spaceId, title, body);
        await record({ pages: [...data.pages, { id, title }] });
        await workspace.labelAdrPage(id);
      }
      for (const { title, lesson, description } of PRACTICE_ISSUES) {
        const { id, key } = await workspace.createIssue(projectId, title, description);
        await record({ issues: [...data.issues, { id, key, title, lesson }] });
      }
      await record({ isComplete: true });
      return data;
    },

    remove: async () => {
      const data = await records.load();
      if (data === null) {
        return;
      }
      await Promise.all([
        ...data.issues.map((issue) => workspace.deleteIssue(issue.id)),
        ...data.pages.map((page) => workspace.deletePage(page.id)),
      ]);
      await records.clear();
    },
  };
}
