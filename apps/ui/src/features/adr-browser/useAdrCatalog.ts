import type { AdrCatalog } from "@contextguard/core";
import { useCallback, useEffect } from "react";

import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

export interface AdrCatalogState {
  readonly catalog: AdrCatalog | undefined;
  readonly error: string | null;
  readonly isBusy: boolean;
  readonly refresh: () => Promise<boolean>;
}

/** Reads the decisions from Confluence. */
export function useAdrCatalog(): AdrCatalogState {
  const bridge = useBridge();
  const { data: catalog, error, isBusy, run } = useRequest<AdrCatalog>();
  const refresh = useCallback(() => run(() => bridge.ask("listAdrs")), [bridge, run]);

  useEffect(() => void refresh(), [refresh]);

  return { catalog, error, isBusy, refresh };
}
