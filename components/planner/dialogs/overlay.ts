import type { SeparatePlansId, Trip } from "@/lib/model";
import type { TravelerView } from "../../travelers/TravelerDialog";
import type { PlanMode } from "../../travelers/separatePlansDraft";

export type Overlay =
  | {
      kind: "separatePlans";
      separatePlansId?: SeparatePlansId;
      mode?: PlanMode;
      fromVisit?: string;
      slot?: { day: string; time: string };
      base: Trip;
    }
  | { kind: "trip-settings"; base: Trip }
  | { kind: "travelers"; first?: Extract<TravelerView, "join" | "help" | "company"> }
  | { kind: "new" | "trips" | "share" | "account" | "legend" | "remove" | "feedback" };

export const chooseCompany: Overlay = { kind: "travelers", first: "company" };
export const asksCompany = (overlay: Overlay | null) =>
  overlay?.kind === "travelers" && overlay.first === "company";
