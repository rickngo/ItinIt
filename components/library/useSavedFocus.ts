import { useEffect, useRef } from "react";
import type { SavedPanelProps } from "./HotelPanel";

type Start = Pick<SavedPanelProps, "focusField"> & Partial<Pick<SavedPanelProps, "focusVisits">>;

/** A panel opens at its visits when asked to, or at the problem of a failed save with no field open. */
export function useSavedFocus({ focusField, focusVisits }: Start, fieldOpen: boolean) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const start = (part: string) => body.current?.querySelector<HTMLElement>(part)?.focus();
    /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- What gets the focus only exists once the panel is drawn. */
    if (focusVisits) start(".detail-entry");
    if (focusField === "error" && !fieldOpen) start(".activity-problem button");
    /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */
  }, [focusVisits, focusField, fieldOpen]);
  return body;
}
