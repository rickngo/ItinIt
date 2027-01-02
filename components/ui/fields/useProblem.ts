import { type RefObject, useId, useState } from "react";
import { flushSync } from "react-dom";
import { clearMarks, markField } from "./markField";

type Problem = { error: string; field?: string; part?: string };

export function useProblem(container: RefObject<HTMLElement | null>, first: Problem = { error: "" }) {
  const [problem, setProblem] = useState(first);
  const errorId = useId();
  function say(error: string, field?: string, part?: string) {
    clearMarks(container.current, errorId);
    flushSync(() => setProblem({ error, field, part }));
  }
  return {
    ...problem,
    errorId,
    clear() {
      clearMarks(container.current, errorId);
      setProblem({ error: "" });
    },
    say,
    show(error: string, field?: string, part?: string) {
      say(error, field, part);
      const within = part && container.current?.querySelector(`[data-part="${part}"]`);
      markField(within || container.current, field, errorId);
    },
  };
}
export type Problems = ReturnType<typeof useProblem>;
