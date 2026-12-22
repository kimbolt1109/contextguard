import { useCallback, useRef, useState } from "react";

interface Progress<T> {
  /** The newest answer. It stays while another request runs, and when one fails. */
  readonly data: T | undefined;
  readonly error: string | null;
  readonly isBusy: boolean;
}

export interface RequestRunner<T> extends Progress<T> {
  /** Sends a request and says whether it worked. When two overlap, the later one counts. */
  readonly run: (send: () => Promise<T>) => Promise<boolean>;
}

export function useRequest<T>(): RequestRunner<T> {
  const [progress, setProgress] = useState<Progress<T>>({
    data: undefined,
    error: null,
    isBusy: false,
  });
  const newest = useRef(0);

  const run = useCallback(async (send: () => Promise<T>): Promise<boolean> => {
    newest.current += 1;
    const id = newest.current;
    const finish = (change: Partial<Progress<T>>): void => {
      if (id === newest.current) {
        setProgress((before) => ({ ...before, ...change, isBusy: false }));
      }
    };
    setProgress((before) => ({ ...before, error: null, isBusy: true }));
    try {
      finish({ data: await send() });
      return true;
    } catch (error) {
      finish({ error: error instanceof Error ? error.message : String(error) });
      return false;
    }
  }, []);

  return { ...progress, run };
}
