import { createContext, useContext } from "react";

import type { Bridge } from "./bridge";

export const BridgeContext = createContext<Bridge | null>(null);

export function useBridge(): Bridge {
  const bridge = useContext(BridgeContext);
  if (bridge === null) {
    throw new Error("This screen was rendered outside of App.");
  }
  return bridge;
}
