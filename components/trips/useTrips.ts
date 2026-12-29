import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Account,
  cloudConfigured,
  type CloudTrip,
  type ClosedTrip,
  loadTripList,
  onSignedOut,
  openAccount,
  watchTrips,
} from "@/lib/cloud";
import type { AccountSettings } from "@/lib/accountSettings";
import { eraseOffline, type OfflineCopy, readOffline } from "@/lib/offline";
import { message } from "../ui/message";
import { useListener } from "../ui/hooks/useListener";
import { usePhotos } from "./usePhotos";

/** Milliseconds. Many changes at once are loaded together, while a single one shows right away. */
const loadGap = 1000;

export type TripsStore = ReturnType<typeof useTrips>;

const sameEntry = (a: CloudTrip, b: CloudTrip) =>
  a.revision === b.revision &&
  a.role === b.role &&
  a.automatic === b.automatic &&
  JSON.stringify([a.access, a.labels, a.members, a.trouble]) ===
    JSON.stringify([b.access, b.labels, b.members, b.trouble]);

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
  const [closed, setClosed] = useState<ClosedTrip[]>([]);
  const [offline, setOffline] = useState<OfflineCopy | null>(null);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const [incoming, setIncoming] = useState<CloudTrip[]>();
  const [interestSignal, setInterestSignal] = useState(0);
  const [photoSignal, setPhotoSignal] = useState(0);
  const photos = usePhotos(account?.id, trips, photoSignal);
  const known = useRef<CloudTrip[]>([]);
  const entry = useCallback((id: string) => known.current.find((c) => c.trip.id === id), []);
  const setTrips = useCallback((change: CloudTrip[] | ((current: CloudTrip[]) => CloudTrip[])) => {
    known.current = typeof change === "function" ? change(known.current) : change;
    showTrips(known.current);
  }, []);

  const lock = useRef(false);
  const writes = useRef(0);
  const loading = useRef(false);
  const wanted = useRef(false);
  const wake = useRef<(() => void) | undefined>(undefined);
  const lastLoad = useRef(-loadGap);
  const heard = useRef(new Map<string, number>());
  const signOuts = useRef(0);

  const refresh = useCallback(async () => {
    wanted.current = true;
    if (loading.current) return wake.current?.();
    if (lock.current) return;
    loading.current = true;
    let pause = 1000;
    const locked = () => lock.current;
    const done = () => !wanted.current || locked();
    const visit = signOuts.current;
    while (!done()) {
      const early = lastLoad.current + loadGap - performance.now();
      if (early > 0) {
        // eslint-disable-next-line no-restricted-properties -- Changes that come close together share one load.
        await new Promise((resolve) => window.setTimeout(resolve, early));
        if (done()) break;
      }
      wanted.current = false;
      lastLoad.current = performance.now();
      const before = writes.current;
      try {
        const { trips: rows, closed } = await loadTripList(known.current);
        if (visit !== signOuts.current) break;
        setClosed(closed);
        // A list that raced a save can miss a new trip. Ask again.
        if (locked() || writes.current !== before) wanted.current = true;
        else setIncoming(rows);
      } catch {
        if (pause > 32_000) break;
        wanted.current = true;
        await new Promise<void>((resolve) => {
          wake.current = resolve;
          // eslint-disable-next-line no-restricted-properties -- A failing server gets a pause between tries.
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
    const visit = signOuts.current;
    const left = () => visit !== signOuts.current;
    // A connected device can still have no route to the server. Don't leave a
    // traveler waiting when there is something to read.
    // eslint-disable-next-line no-restricted-properties -- It limits how long the server may take.
    const waiting = copy && window.setTimeout(() => !left() && setOffline(copy), 5000);
    return (copy && !navigator.onLine ? Promise.reject(Error("Offline")) : openAccount())
      .then(({ account, trips: rows, closed }) => {
        if (left()) return;
        if (!rows.length && !closed.length) eraseOffline();
        setAccount(account);
        setTrips(rows);
        setClosed(closed);
        setLoadedAt(Date.now());
        setError("");
        setOffline(null);
      })
      .catch((e: unknown) => {
        if (left()) return;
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
      signOuts.current++;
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
        if (lock.current && revision !== null)
          return void heard.current.set(trip, Math.max(revision, heard.current.get(trip) ?? 0));
        const shown = entry(trip);
        if (shown && revision !== null && shown.revision >= revision) return;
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
  }, [accountId, entry, refresh]);
  // Coming back to the tab is told in two ways at once. A load that has just begun answers both.
  const returned = () => {
    if (document.visibilityState === "visible" && (!loading.current || wake.current)) void refresh();
  };
  useListener("window", ["focus", "online"], returned, { active: !!accountId });
  useListener("document", "visibilitychange", returned, { active: !!accountId });

  useEffect(() => {
    if (!offline) return;
    // eslint-disable-next-line no-restricted-properties -- The server can come back without the browser noticing.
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
    closed,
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
    entry,
    latest: (id: string) => entry(id)?.trip,
    wrote: (saved?: CloudTrip) => {
      writes.current++;
      if (saved) known.current = known.current.map((c) => (c.trip.id === saved.trip.id ? saved : c));
      if (incoming) wanted.current = true;
      setIncoming(undefined);
    },
    begin: () => {
      lock.current = true;
    },
    settle: () => {
      lock.current = false;
      for (const [id, revision] of heard.current) {
        const shown = entry(id);
        if (!shown || shown.revision < revision) wanted.current = true;
      }
      heard.current.clear();
      if (wanted.current) void refresh();
    },
    apply: (rows: CloudTrip[]) => {
      setTrips((current) => adopt(current, rows));
      setLoadedAt(Date.now());
      setIncoming((waiting) => (rows === incoming && waiting !== rows ? waiting : undefined));
    },
    hold: setIncoming,
    reload: async () => {
      const { trips: rows, closed } = await loadTripList(known.current);
      setClosed(closed);
      writes.current++;
      return rows;
    },
  };
}
