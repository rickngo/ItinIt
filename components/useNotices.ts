import { useEffect, useState } from "react";
import { EarlierEditError } from "./useSaveQueue";

export const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";

/** Names what stayed as it was, with a way to try again once the change could be sent. */
const failure = (what: string, e: unknown, retry?: () => void) => ({
  text: "Couldn’t " + what + ". " + message(e).replace(/^Couldn’t connect\. | and try again(?=\.$)/g, ""),
  retry,
});

/** The planner's messages: what was just saved, and what couldn't be. */
export function useNotices() {
  const [error, setError] = useState<{ text: string; retry?: () => void } | null>(null);
  const [result, setResult] = useState("");
  useEffect(() => {
    if (!result) return;
    const timeout = window.setTimeout(() => setResult(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [result]);
  /** Tells what stayed as it was. Edits that were waiting for a failed one join its message. */
  function report(what: string, e: unknown, retry?: () => void) {
    const problem = failure(what, e, retry);
    setError((shown) =>
      shown && e instanceof EarlierEditError
        ? {
            text: shown.text + " " + problem.text,
            retry: () => {
              shown.retry?.();
              problem.retry?.();
            },
          }
        : problem,
    );
  }

  function clear() {
    setResult("");
    setError(null);
  }
  return { error, setError, result, setResult, report, clear };
}
