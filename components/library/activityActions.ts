import type { ActivityId, SavedActivity } from "@/lib/model";
import type { Selection } from "../selection/selection";
import type { PlaceFillTarget } from "./areaPrompt";
import type { ActivityEdits } from "./useActivityEdits";

export type ActivityActions = {
  group: Selection;
  edits: ActivityEdits;
  selected?: string;
  details: (id: ActivityId, visits?: boolean) => void;
  fill: (id: ActivityId, part: PlaceFillTarget) => void;
  schedule: (activity: SavedActivity) => void;
  remove: (id: ActivityId) => Promise<void>;
};
