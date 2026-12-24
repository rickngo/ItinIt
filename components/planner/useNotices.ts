import { useCallback, useEffect, useState } from "react";
import type { DamagedTrip } from "@/lib/cloud";
import { message } from "../ui/message";
import { EarlierEditError } from "./useSaveQueue";

/** Names what stayed as it was, with a way to try again once the change could be sent. */
const failure = (what: string, e: unknown, retry?: () => void) => ({
  text: "Couldn’t " + what + ". " + message(e).replace(/^Couldn’t connect\. | and try again(?=\.$)/g, ""),
  retry,
});

/** The planner's messages: what was just saved, and what couldn't be. */
export function useNotices(unreadable: DamagedTrip[]) {
  const [error, setError] = useState<{ text: string; retry?: () => void } | null>(() =>
    unreadable.length
      ? { text: unreadable.map((t) => "“" + t.title + "” is damaged and can’t be opened.").join(" ") }
      : null,
  );
  const [{ text: result, undoable }, showResult] = useState({ text: "", undoable: false });
  /** `undoable` offers Undo beside the words where the header has no button for it. */
  const setResult = useCallback(
    (text: string, undoable = false) => showResult({ text, undoable: !!text && undoable }),
    [],
  );
  useEffect(() => {
    if (!result) return;
    const timeout = window.setTimeout(() => setResult(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [result, setResult]);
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
  return { error, setError, result, undoable, setResult, report, clear };
}
