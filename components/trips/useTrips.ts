import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type Account,
  cloudConfigured,
  type CloudTrip,
  type DamagedTrip,
  loadCloudTrips,
  onSignedOut,
  openAccount,
  watchTrips,
} from "@/lib/cloud";
import { eraseOffline, type OfflineCopy, readOffline } from "@/lib/offline";
import { message } from "../ui/message";
import { usePhotos } from "./usePhotos";

export type TripsStore = ReturnType<typeof useTrips>;

const sameEntry = (a: CloudTrip, b: CloudTrip) =>
  a.revision === b.revision &&
  a.role === b.role &&
  a.automatic === b.automatic &&
  JSON.stringify([a.access, a.labels, a.members]) === JSON.stringify([b.access, b.labels, b.members]);

// Keep the object of an unchanged trip, and never step back behind a save that
// finished while an older list was still loading.
function adopt(current: CloudTrip[], rows: CloudTrip[]) {
  return rows.map((row) => {
    const known = current.find((c) => c.trip.id === row.trip.id);
    return known && (known.revision > row.revision || sameEntry(known, row)) ? known : row;
  });
}

/** The signed-in account, its cloud trips and other people's changes to them. */
export function useTrips() {
  const [account, setAccount] = useState<Account | null>(null);
  const [trips, setTrips] = useState<CloudTrip[]>();
  const [unreadable, setUnreadable] = useState<DamagedTrip[]>([]);
  const [offline, setOffline] = useState<OfflineCopy | null>(null);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  // A list from the server waits here until no edit would be disturbed.
  const [incoming, setIncoming] = useState<CloudTrip[]>();
  const [interestSignal, setInterestSignal] = useState(0);
  const [photoSignal, setPhotoSignal] = useState(0);
  const photos = usePhotos(account?.id, trips, photoSignal);
  const known = useRef<CloudTrip[]>([]);
  useLayoutEffect(() => {
    known.current = trips ?? [];
  }, [trips]);

  // The planner holds this lock while it writes.
  const lock = useRef(false);
  const writes = useRef(0);
  const loading = useRef(false);
  const wanted = useRef(false);
  /** Ends the pause after a failed load, so that the next attempt starts now. */
  const wake = useRef<(() => void) | undefined>(undefined);
  // Signals that arrived while the planner was writing, by trip. Most are about its own saves.
  const heard = useRef(new Map<string, number>());

  const refresh = useCallback(async () => {
    wanted.current = true;
    if (loading.current) return wake.current?.();
    if (lock.current) return;
    loading.current = true;
    let pause = 1000;
    while (wanted.current && !lock.current) {
      wanted.current = false;
      const before = writes.current;
      try {
        const rows = await loadCloudTrips(known.current);
        // A list that raced a save can miss a new trip. Ask again.
        if (lock.current || writes.current !== before) wanted.current = true;
        else setIncoming(rows);
      } catch {
        // Try again after a second, then less and less often. After a minute, the next
        // signal, focus or reconnection starts over. A save reports its own failure.
        if (pause > 32_000) break;
        wanted.current = true;
        await new Promise<void>((resolve) => {
          wake.current = resolve;
          window.setTimeout(resolve, pause);
        });
        wake.current = undefined;
        pause *= 2;
      }
    }
    loading.current = false;
  }, []);

  const open = useCallback(() => {
    const copy = readOffline();
    // A connected device can still have no route to the server. Don't leave a
    // traveler waiting when there is something to read.
    const waiting = copy && window.setTimeout(() => setOffline(copy), 5000);
    return (copy && !navigator.onLine ? Promise.reject(Error("Offline")) : openAccount())
      .then(({ account, trips: rows, unreadable }) => {
        if (!rows.length) eraseOffline();
        setAccount(account);
        setTrips(rows);
        setUnreadable(unreadable);
        setLoadedAt(Date.now());
        setError("");
        setOffline(null);
      })
      .catch((e) => {
        if (copy) setOffline(copy);
        else setError(message(e, "Your trips could not be loaded."));
      })
      .finally(() => {
        if (waiting) window.clearTimeout(waiting);
      });
  }, []);

  useEffect(() => {
    if (!cloudConfigured) return;
    void open();
    return onSignedOut(() => {
      eraseOffline();
      setOffline(null);
      setAccount(null);
      setTrips([]);
    });
  }, [open]);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    const stop = watchTrips(
      accountId,
      ({ event, trip, revision }) => {
        if (event === "photo") return setPhotoSignal((n) => n + 1);
        if (event === "interest") return setInterestSignal((n) => n + 1);
        // Our own saves come back too. Only load what we don't have.
        if (lock.current && revision !== null)
          return void heard.current.set(trip, Math.max(revision, heard.current.get(trip) ?? 0));
        const entry = known.current.find((c) => c.trip.id === trip);
        if (entry && revision !== null && entry.revision >= revision) return;
        void refresh();
      },
      () => {
        void refresh();
        setInterestSignal((n) => n + 1);
        setPhotoSignal((n) => n + 1);
      },
    );
    const returned = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", returned);
    window.addEventListener("online", returned);
    document.addEventListener("visibilitychange", returned);
    return () => {
      stop();
      // Nobody is waiting for this account's trips anymore.
      wanted.current = false;
      wake.current?.();
      window.removeEventListener("focus", returned);
      window.removeEventListener("online", returned);
      document.removeEventListener("visibilitychange", returned);
    };
  }, [accountId, refresh]);

  // Leave the offline copy as soon as the server answers again.
  useEffect(() => {
    if (!offline) return;
    const retry = () => void open();
    window.addEventListener("online", retry);
    const timer = window.setInterval(() => {
      if (navigator.onLine) retry();
    }, 30_000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, [offline, open]);

  return {
    account,
    setAccount,
    trips,
    setTrips,
    /** Trips that were left out when the app opened, because they can't be read. */
    unreadable,
    offline,
    error,
    open: () => {
      setError("");
      void open();
    },
    refresh,
    loadedAt,
    incoming,
    interestSignal,
    photos,
    /** The trip as this device last saw it saved, also between a save and the next render. */
    latest: (id: string) => known.current.find((c) => c.trip.id === id)?.trip,
    /** Record a finished write, so that an older list can't replace it. */
    wrote: (saved?: CloudTrip) => {
      writes.current++;
      if (saved) known.current = known.current.map((c) => (c.trip.id === saved.trip.id ? saved : c));
      // The waiting list may hold news about another trip.
      if (incoming) wanted.current = true;
      setIncoming(undefined);
    },
    /** Hold lists from the server back until the planner has finished writing. */
    begin: () => {
      lock.current = true;
    },
    /** The planner has finished writing. Pick up signals that arrived meanwhile. */
    settle: () => {
      lock.current = false;
      for (const [id, revision] of heard.current) {
        const entry = known.current.find((c) => c.trip.id === id);
        if (!entry || entry.revision < revision) wanted.current = true;
      }
      heard.current.clear();
      if (wanted.current) void refresh();
    },
    apply: (rows: CloudTrip[]) => {
      setTrips((current) => adopt(current ?? [], rows));
      setLoadedAt(Date.now());
      // While the waiting list is shown, a newer one can arrive. That one waits for its own turn.
      // A list that was asked for just now, as after joining a trip, replaces whatever waits.
      setIncoming((waiting) => (rows === incoming && waiting !== rows ? waiting : undefined));
    },
    /** Hand over a list that the planner may not be ready to show. */
    hold: setIncoming,
    /** Load now and hand back the list, without waiting for a quiet moment. */
    reload: async () => {
      const rows = await loadCloudTrips(known.current);
      writes.current++;
      return rows;
    },
  };
}
