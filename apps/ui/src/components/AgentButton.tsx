import { useEffect, useState, type ReactNode } from "react";

import { useBridge } from "@/lib/useBridge";
import { useRequest } from "@/lib/useRequest";

import { Problem } from "./Status";

interface AgentButtonProps {
  /** Waits in the chat box for the person to send it. */
  readonly question: string;
  readonly children: ReactNode;
}

/** Opens the ContextGuard agent. Shows nothing on a site without Rovo. */
export function AgentButton({ question, children }: AgentButtonProps) {
  const bridge = useBridge();
  const [isAvailable, setIsAvailable] = useState(false);
  const { error, isBusy, run } = useRequest<void>();

  useEffect(() => {
    let isCurrent = true;
    void bridge.hasAgent().then((hasAgent) => {
      if (isCurrent) {
        setIsAvailable(hasAgent);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [bridge]);

  if (!isAvailable) {
    return null;
  }
  return (
    <>
      <button
        className="button"
        type="button"
        disabled={isBusy}
        onClick={() => void run(() => bridge.askAgent(question))}
      >
        {children}
      </button>
      {error !== null && (
        <Problem message="Rovo did not open. Open Rovo chat yourself and pick the ContextGuard agent." />
      )}
    </>
  );
}
