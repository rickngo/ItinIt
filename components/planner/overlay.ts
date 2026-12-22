import type { ItemDraft, Trip } from "@/lib/model";
import type { PlanMode } from "../travelers/useSplitForm";

/** The one dialog that is open over the planner. */
export type Overlay =
  | {
      kind: "split";
      splitId?: string;
      mode?: PlanMode;
      fromVisit?: string;
      slot?: { day: string; time: string };
      base: Trip;
    }
  | { kind: "item"; initial: ItemDraft; fresh: boolean; base: Trip }
  | { kind: "trip-settings"; base: Trip }
  | { kind: "travelers"; joining?: boolean; helping?: boolean }
  | { kind: "new" | "trips" | "share" | "account" | "legend" | "remove" };
