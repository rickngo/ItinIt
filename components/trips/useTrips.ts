import { useCallback, useEffect, useRef, useState } from "react";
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
import type { AccountSettings } from "@/lib/accountSettings";
import { eraseOffline, type OfflineCopy, readOffline } from "@/lib/offline";
import { message } from "../ui/message";
import { useListener } from "../ui/hooks/useListener";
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

export function useTrips() {
  const [account, setAccount] = useState<Account | null>(null);
  const [trips, showTrips] = useState<CloudTrip[]>();
  const [unreadable, setUnreadable] = useState<DamagedTrip[]>([]);
  const [offline, setOffline] = useState<OfflineCopy | null>(null);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  // A list from the server waits here until no edit would be disturbed.
  const [incoming, setIncoming] = useState<CloudTrip[]>();
  const [interestSignal, setInterestSignal] = useState(0);
  const [photoSignal, setPhotoSignal] = useState(0);
  const photos = usePhotos(account?.id, trips, photoSignal);
  // What the server is known to have, also between two draws.
  const known = useRef<CloudTrip[]>([]);
  const setTrips = useCallback((change: CloudTrip[] | ((current: CloudTrip[]) => CloudTrip[])) => {
    known.current = typeof change === "function" ? change(known.current) : change;
    showTrips(known.current);
  }, []);

  const lock = useRef(false);
  const writes = useRef(0);
  const loading = useRef(false);
  const wanted = useRef(false);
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
  }, [setTrips]);

  useEffect(() => {
    if (!cloudConfigured) return;
    void open();
    return onSignedOut(() => {
      eraseOffline();
      setOffline(null);
      setAccount(null);
      setTrips([]);
    });
  }, [open, setTrips]);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    const stop = watchTrips(
      accountId,
      (signal) => {
        if (signal.event === "photo") return setPhotoSignal((n) => n + 1);
        if (signal.event === "interest") return setInterestSignal((n) => n + 1);
        const { trip, revision } = signal;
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
    return () => {
      stop();
      wanted.current = false;
      wake.current?.();
    };
  }, [accountId, refresh]);
  const returned = () => {
    if (document.visibilityState === "visible") void refresh();
  };
  useListener("window", ["focus", "online"], returned, { active: !!accountId });
  useListener("document", "visibilitychange", returned, { active: !!accountId });

  useEffect(() => {
    if (!offline) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) void open();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [offline, open]);
  useListener("window", "online", () => void open(), { active: !!offline });

  return {
    account,
    setAccount,
    keepSettings: (settings: AccountSettings) => setAccount((current) => current && { ...current, settings }),
    trips,
    setTrips,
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
    latest: (id: string) => known.current.find((c) => c.trip.id === id)?.trip,
    /** Record a finished write, so that an older list can't replace it. */
    wrote: (saved?: CloudTrip) => {
      writes.current++;
      if (saved) known.current = known.current.map((c) => (c.trip.id === saved.trip.id ? saved : c));
      // The waiting list may hold news about another trip.
      if (incoming) wanted.current = true;
      setIncoming(undefined);
    },
    begin: () => {
      lock.current = true;
    },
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
      setTrips((current) => adopt(current, rows));
      setLoadedAt(Date.now());
      // While the waiting list is shown, a newer one can arrive. That one waits for its own turn.
      // A list that was asked for just now, as after joining a trip, replaces whatever waits.
      setIncoming((waiting) => (rows === incoming && waiting !== rows ? waiting : undefined));
    },
    hold: setIncoming,
    reload: async () => {
      const rows = await loadCloudTrips(known.current);
      writes.current++;
      return rows;
    },
  };
}
