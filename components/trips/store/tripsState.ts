import type { Account, ClosedTrip, ListedTrip } from "@/lib/cloud";
import type { OfflineCopy } from "@/lib/offline";

export type TripsState = {
  account: Account | null;
  trips?: ListedTrip[];
  closed: ClosedTrip[];
  lost?: string;
  offline: OfflineCopy | null;
  error: string;
  loadedAt: number;
  incoming?: ListedTrip[];
  photoSignal: number;
};

const nothing: TripsState = {
  account: null,
  closed: [],
  offline: null,
  error: "",
  loadedAt: 0,
  photoSignal: 0,
};

export function createTripsState() {
  let state = nothing;
  const listeners = new Set<() => void>();
  return {
    read: () => state,
    set: (change: Partial<TripsState>) => {
      state = { ...state, ...change };
      for (const changed of listeners) changed();
    },
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
  };
}
export type TripsStateHolder = ReturnType<typeof createTripsState>;
