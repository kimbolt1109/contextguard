import type { ComponentType } from "react";

import { DriftPanel } from "@/features/drift-panel/DriftPanel";
import { HomePage } from "@/features/home/HomePage";
import { PageContract } from "@/features/page-contract/PageContract";
import type { Bridge } from "@/lib/bridge";
import { BridgeContext } from "@/lib/useBridge";

/** One bundle serves every module. The keys are the module keys in the Forge manifest. */
const SCREENS: ReadonlyMap<string, ComponentType> = new Map([
  ["issue-check", DriftPanel],
  ["home", HomePage],
  ["page-contract", PageContract],
]);

export function App({ bridge }: { readonly bridge: Bridge }) {
  const Screen = SCREENS.get(bridge.moduleKey);
  return (
    <BridgeContext value={bridge}>
      {Screen === undefined ? (
        <p className="notice">ContextGuard has no screen called “{bridge.moduleKey}”.</p>
      ) : (
        <Screen />
      )}
    </BridgeContext>
  );
}
