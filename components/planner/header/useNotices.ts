import { useCallback, useState } from "react";
import type { DamagedTrip } from "@/lib/cloud";
import { message } from "../../ui/message";
import { useTimer } from "../../ui/hooks/useTimer";
import { EarlierEditError } from "../saving/useSaveQueue";

const failure = (what: string, e: unknown, retry?: () => void) => ({
  text: "Couldn’t " + what + ". " + message(e).replace(/^Couldn’t connect\. | and try again(?=\.$)/g, ""),
  retry,
});

export function useNotices(unreadable: DamagedTrip[]) {
  const [error, setError] = useState<{ text: string; retry?: () => void } | null>(() =>
    unreadable.length
      ? { text: unreadable.map((t) => "“" + t.title + "” is damaged and can’t be opened.").join(" ") }
      : null,
  );
  const [{ text: result, undoable }, showResult] = useState({ text: "", undoable: false });
  const { start, stop } = useTimer();
  const setResult = useCallback(
    (text: string, undoable = false) => {
      showResult({ text, undoable: !!text && undoable });
      if (text) start(() => showResult({ text: "", undoable: false }), 6000);
      else stop();
    },
    [start, stop],
  );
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
