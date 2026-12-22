import { createContext, useContext, type ReactNode } from "react";

/** Other unsaved drafts, shown under the heading of whichever side panel is open. */
export const PausedDrafts = createContext<ReactNode>(null);

export function PausedDraftsRow() {
  return useContext(PausedDrafts);
}
