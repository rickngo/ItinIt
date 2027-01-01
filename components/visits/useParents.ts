import { useMemo } from "react";
import { type ItemId, agendaItems, isPlacedActivity, type Trip } from "@/lib/model";

export function useParents(trip: Trip, id: ItemId) {
  return useMemo(() => {
    const items = agendaItems(trip);
    return {
      parents: items.filter((item) => item.kind === "visit").filter((item) => item.holds && item.id !== id),
      inside: items.filter(isPlacedActivity).filter((item) => item.parentId === id),
    };
  }, [trip, id]);
}
