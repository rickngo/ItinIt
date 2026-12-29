import { useEffect } from "react";
import { noteProblem } from "@/lib/problems";

export function useProblem(what: string, error: unknown) {
  useEffect(() => {
    noteProblem(what, error);
  }, [what, error]);
}
