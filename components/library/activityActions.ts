import type { SavedActivity } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { AreaPart } from "./areaPrompt";
import type { ActivityEdits } from "./useActivityEdits";

export type ActivityActions = {
  group: Selection;
  edits: ActivityEdits;
  selected?: string;
  details: (id: string, visits?: boolean) => void;
  fill: (id: string, part: AreaPart) => void;
  schedule: (activity: SavedActivity) => void;
  remove: (id: string) => Promise<void>;
};
