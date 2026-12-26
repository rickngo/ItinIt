import { type RefObject, useId, useState } from "react";
import { flushSync } from "react-dom";
import { clearMarks, markField } from "../ui/fields/markField";

export function useProblem(form: RefObject<HTMLFormElement | null>) {
  const [error, setError] = useState("");
  const errorId = useId();
  return {
    error,
    errorId,
    clear() {
      clearMarks(form.current, errorId);
      setError("");
    },
    show(problem: string, field?: string) {
      clearMarks(form.current, errorId);
      flushSync(() => setError(problem));
      markField(form.current, field, errorId);
    },
  };
}
