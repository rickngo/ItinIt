import { useMemo } from "react";
import { agendaItems, isPlacedActivity, isTimed, type Trip } from "@/lib/model";

/** The parent activities that something could be part of, and what is inside it when it is one. */
export function useParents(trip: Trip, id: string) {
  return useMemo(() => {
    const items = agendaItems(trip);
    return {
      parents: items.filter(isTimed).filter((item) => item.holds && item.id !== id),
      inside: items.filter(isPlacedActivity).filter((item) => item.parentId === id),
    };
  }, [trip, id]);
}
