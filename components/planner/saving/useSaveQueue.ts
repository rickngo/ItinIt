import { useState, useSyncExternalStore } from "react";
import type { Trip } from "@/lib/model";
import type { TripsStore } from "../../trips/useTrips";
import { createSaveQueue } from "./saveQueue";

/** Connects the page to the queue behind it. */
export function useSaveQueue({ begin, latest, settle }: TripsStore) {
  const [queue] = useState(() => createSaveQueue({ begin, latest, settle }));
  const { ahead, busy, pending } = useSyncExternalStore(queue.subscribe, queue.read, queue.read);
  const { run, current } = queue;
  return { run, current, busy, pending, shown: (trip: Trip) => ahead[trip.id] ?? trip };
}
