import { calendarEdits } from "./calendarEdits";
import type { EditParts } from "./editContext";
import { placementNotice } from "./placementNotice";
import { savedStays } from "./savedStays";
import { newItems } from "./newItems";
import { quickEdits } from "./quickEdits";
import { savedVisits } from "./savedVisits";
import { useKeepChange } from "./useKeepChange";

export function useVisitEdits(parts: EditParts) {
  const { keeping, keepChange } = useKeepChange(parts.saves, parts.notices);
  const context = { ...parts, keepChange, words: placementNotice(parts.trip, parts.names) };
  return {
    keeping,
    keepChange,
    ...newItems(context),
    ...savedVisits(context),
    ...savedStays(context),
    ...calendarEdits(context),
    ...quickEdits(context),
  };
}
