import { useCallback, useRef, useState } from "react";
import { ConnectionError, type ClosedTrip, isFinal } from "@/lib/cloud";
import { goneMessage } from "../../trips/goneMessage";
import { message } from "../../ui/message";
import { useTimer } from "../../ui/hooks/useTimer";

export type Retry = () => Promise<void>;
type Failure = { text: string; reason: string; offline: boolean; retry: Retry; subject?: string };

const why = (e: unknown) => message(e).replace(/^Couldn’t connect\. | and try again(?=\.$)/g, "");

const describe = (failures: Failure[]) =>
  [
    ...new Set(
      failures.flatMap(({ text, reason }, i) =>
        failures[i + 1]?.reason === reason ? [text] : [text, reason],
      ),
    ),
  ].join(" ");

const whyClosed = {
  damaged: "is damaged and can’t be opened.",
  browser: "needs a newer browser.",
  app: "needs a newer ItinIt. Reload the page.",
};

export function useNotices({ closed, lost }: { closed: ClosedTrip[]; lost?: string }) {
  const [notice, setNotice] = useState(() =>
    [
      ...(lost ? [goneMessage(lost) + "."] : []),
      ...closed.map((t) => "“" + t.title + "” " + whyClosed[t.reason]),
    ].join(" "),
  );
  const [failures, showFailures] = useState<Failure[]>([]);
  const waiting = useRef<Failure[]>([]);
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
  function wait(next: Failure[]) {
    waiting.current = next;
    showFailures(next);
  }
  const forget = (subject: string) => wait(waiting.current.filter((f) => f.subject !== subject));

  function report(what: string, e: unknown, retry?: Retry, subject?: string) {
    const text = "Couldn’t " + what + ".";
    if (!retry || isFinal(e)) return setNotice(text + " " + why(e));
    wait([
      ...waiting.current,
      { text, reason: why(e), offline: e instanceof ConnectionError, retry, subject },
    ]);
  }

  async function retry() {
    const failed = waiting.current;
    wait([]);
    for (const [i, failure] of failed.entries()) {
      await failure.retry();
      if (waiting.current.some((f) => f.offline)) return wait([...waiting.current, ...failed.slice(i + 1)]);
    }
  }

  function clear() {
    setResult("");
    setNotice("");
  }
  const text = [notice, describe(failures)].filter(Boolean).join(" ");
  return {
    error: text ? { text, retry: failures.length ? () => void retry() : undefined } : null,
    failing: failures.length > 0,
    setNotice,
    dismiss: () => {
      setNotice("");
      wait([]);
    },
    result,
    undoable,
    setResult,
    report,
    forget,
    clear,
  };
}
