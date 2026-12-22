import type { IssueCheck } from "@contextguard/core";
import { useCallback, useEffect } from "react";

import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

export interface DriftReportState {
  readonly check: IssueCheck | undefined;
  readonly error: string | null;
  readonly isBusy: boolean;
  readonly refresh: () => Promise<boolean>;
  readonly accept: (findingId: string, reason: string) => Promise<boolean>;
  readonly withdraw: (findingId: string) => Promise<boolean>;
}

/** Checks the open issue, and takes over the new check that follows every decision. */
export function useDriftReport(): DriftReportState {
  const bridge = useBridge();
  const { data: check, error, isBusy, run } = useRequest<IssueCheck>();
  const refresh = useCallback(() => run(() => bridge.ask("checkIssue")), [bridge, run]);

  useEffect(() => void refresh(), [refresh]);

  return {
    check,
    error,
    isBusy,
    refresh,
    accept: (findingId, reason) => run(() => bridge.ask("waiveFinding", { findingId, reason })),
    withdraw: (findingId) => run(() => bridge.ask("withdrawWaiver", { findingId })),
  };
}
