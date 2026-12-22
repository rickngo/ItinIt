import type { SavedActivity } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { ActivityEdits } from "./useActivityEdits";

export type ActivityActions = {
  group: Selection;
  edits: ActivityEdits;
  selected?: string;
  details: (id: string, visits?: boolean) => void;
  schedule: (activity: SavedActivity) => void;
  create: (name: string, added: (id: string) => void) => Promise<void>;
  manage: () => void;
  entry?: { name: string; error?: string };
  setEntry: (entry?: { name: string; error?: string }) => void;
};
