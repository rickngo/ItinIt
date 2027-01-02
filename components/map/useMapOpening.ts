import { useEffect, useSyncExternalStore } from "react";
import { countMap, MapLimitError } from "@/lib/cloud";
import type { TripId } from "@/lib/model";
import { noteProblem } from "@/lib/problems";

type State = "waiting" | "allowed" | "limited" | "failed";
export type MapOpening = { state: State; retry: () => void };

const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function createOpening() {
  let state: State | undefined;
  function show(next: State) {
    state = next;
    for (const listener of listeners) listener();
  }
  async function open(trip: TripId) {
    if (state === "waiting" || state === "allowed") return;
    show("waiting");
    try {
      await countMap(trip);
      show("allowed");
    } catch (error) {
      if (error instanceof MapLimitError) return show("limited");
      noteProblem("Map", error);
      show("failed");
    }
  }
  return { read: () => state ?? "waiting", open };
}

const openings = { plans: createOpening(), editing: createOpening() };

export function useMapOpening(map: keyof typeof openings, trip: TripId): MapOpening {
  const { open, read } = openings[map];
  const state = useSyncExternalStore(listen, read, () => "waiting" as const);
  useEffect(() => {
    void open(trip);
  }, [open, trip]);
  return { state, retry: () => void open(trip) };
}
