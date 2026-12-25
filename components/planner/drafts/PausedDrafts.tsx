import { createContext, useContext, type ReactNode } from "react";

export const PausedDrafts = createContext<ReactNode>(null);

export function PausedDraftsRow() {
  return useContext(PausedDrafts);
}
