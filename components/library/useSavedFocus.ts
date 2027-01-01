import { useRef } from "react";
import { useWhenReady } from "../ui/hooks/useWhenReady";
import type { SavedPanelProps } from "./SavedPanelFrame";

type Start = Pick<SavedPanelProps, "focusField"> & Partial<Pick<SavedPanelProps, "focusVisits">>;

export function useSavedFocus({ focusField, focusVisits }: Start, fieldOpen: boolean) {
  const body = useRef<HTMLDivElement>(null);
  const problem = focusField === "error" && !fieldOpen && ".activity-problem button";
  useWhenReady(problem || (focusVisits && ".detail-entry"), (part) =>
    body.current?.querySelector<HTMLElement>(part)?.focus(),
  );
  return body;
}
