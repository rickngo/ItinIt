import { useCallback, useEffect, useRef, useState } from "react";
import { type CloudTrip, loadPhotos, type Photos } from "@/lib/cloud";

const none: Photos = { photos: {}, travelers: {} };

/** The photos of everyone on the account's trips. Until they load, and if they can't, initials show. */
export function usePhotos(accountId: string | undefined, trips: CloudTrip[] | undefined, signal: number) {
  const [state, setState] = useState<{ account?: string; loaded: Photos }>({ loaded: none });
  // Somebody who joins or changes traveler brings a photo along.
  const people = JSON.stringify(trips?.map((c) => [c.trip.id, c.access.selfId, c.access.linkedIds]));
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!accountId) return;
    const request = ++asked.current;
    const loaded = await loadPhotos().catch(() => undefined);
    if (loaded && request === asked.current) setState({ account: accountId, loaded });
  }, [accountId]);
  useEffect(() => void load(), [load, people, signal]);
  const { photos, travelers } = state.account === accountId ? state.loaded : none;
  return {
    load,
    own: accountId ? photos[accountId] : undefined,
    /** By traveler ID, for one trip. */
    on: useCallback(
      (tripId: string) => {
        const found = new Map<string, string>();
        for (const [traveler, account] of Object.entries(travelers[tripId] ?? {}))
          if (photos[account]) found.set(traveler, photos[account]);
        return found;
      },
      [photos, travelers],
    ),
  };
}
