import type { AccountId, TripId } from "@/lib/model";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadPhotos, type Photos, type ListedTrip } from "@/lib/cloud";

const none: Photos = { photos: {}, travelers: {}, versions: {} };

export function usePhotos(accountId: AccountId | undefined, trips: ListedTrip[] | undefined, signal: number) {
  const [state, setState] = useState<{ account?: AccountId; loaded: Photos }>({ loaded: none });
  const people = JSON.stringify(trips?.map((c) => [c.trip.id, c.access.selfId, c.access.linkedIds]));
  const asked = useRef(0);
  const known = useRef(state);
  const load = useCallback(async () => {
    if (!accountId) return;
    const request = ++asked.current;
    const { account, loaded: before } = known.current;
    const loaded = await loadPhotos(account === accountId ? before : undefined).catch(() => undefined);
    if (!loaded || request !== asked.current) return;
    known.current = { account: accountId, loaded };
    setState(known.current);
  }, [accountId]);
  const drop = useCallback(() => void asked.current++, []);
  useEffect(() => {
    void load();
    return drop;
  }, [load, drop, people, signal]);
  const { photos, travelers } = state.account === accountId ? state.loaded : none;
  return {
    load,
    own: accountId ? photos[accountId] : undefined,
    on: useCallback(
      (tripId: TripId) => {
        const found = new Map<string, string>();
        for (const [traveler, account] of Object.entries(travelers[tripId] ?? {}))
          if (photos[account]) found.set(traveler, photos[account]);
        return found;
      },
      [photos, travelers],
    ),
  };
}
