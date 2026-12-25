import { useCallback, useEffect, useRef } from "react";

export function useTimer() {
  const timer = useRef<number>(undefined);
  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  const start = useCallback(
    (run: () => void, after: number) => {
      stop();
      // eslint-disable-next-line no-restricted-properties -- This is the shared timer.
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        run();
      }, after);
    },
    [stop],
  );
  const running = useCallback(() => timer.current !== undefined, []);
  useEffect(() => stop, [stop]);
  return { start, stop, running };
}
