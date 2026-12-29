import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Account,
  cloudConfigured,
  type CloudTrip,
  type ClosedTrip,
  isOpened,
  laterOf,
  loadTripList,
  onSignedOut,
  openAccount,
  type ListedTrip,
  type TripList,
  type TripRequest,
  watchTrips,
} from "@/lib/cloud";
import type { AccountSettings } from "@/lib/accountSettings";
import { eraseOffline, type OfflineCopy, readOffline } from "@/lib/offline";
import { idsOf, joined, only, type Scope } from "@/lib/scope";
import { message } from "../ui/message";
import { useListener } from "../ui/hooks/useListener";
import { usePhotos } from "./usePhotos";

/** Milliseconds. Many changes at once are loaded together, while a single one shows right away. */
const loadGap = 1000;

export type TripsStore = ReturnType<typeof useTrips>;

const sameTrip = (a: ListedTrip, b: ListedTrip) =>
  a.revision === b.revision &&
  a.unopened === b.unopened &&
  a.role === b.role &&
  a.automatic === b.automatic &&
  JSON.stringify([a.access, a.labels, a.members, a.trouble]) ===
    JSON.stringify([b.access, b.labels, b.members, b.trouble]);

// Keep the object of an unchanged trip.
function adopt(current: ListedTrip[], rows: ListedTrip[]) {
  return rows.map((row) => {
    const known = current.find((c) => c.trip.id === row.trip.id);
    return known && sameTrip(known, row) ? known : laterOf(known, row);
  });
}

type InterestListener = (activities: Scope, tripId?: string) => void;

export function useTrips() {
  const [account, setAccount] = useState<Account | null>(null);
  const [trips, showTrips] = useState<ListedTrip[]>();
  const [closed, showClosed] = useState<ClosedTrip[]>([]);
  const [offline, setOffline] = useState<OfflineCopy | null>(null);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const [incoming, setIncoming] = useState<ListedTrip[]>();
  const [photoSignal, setPhotoSignal] = useState(0);
  const photos = usePhotos(account?.id, trips, photoSignal);
  const known = useRef<ListedTrip[]>([]);
  const knownClosed = useRef<ClosedTrip[]>([]);
  const waiting = useRef<ListedTrip[]>(undefined);
  const interestListeners = useRef(new Set<InterestListener>());
  const openedTrip = useCallback(
    (id: string) => known.current.filter(isOpened).find((c) => c.trip.id === id),
    [],
  );
  const setClosed = useCallback((closed: ClosedTrip[]) => {
    knownClosed.current = closed;
    showClosed(closed);
  }, []);
  const hold = useCallback((rows?: ListedTrip[]) => {
    waiting.current = rows;
    setIncoming(rows);
  }, []);
  const latestList = useCallback(
    (): TripList => ({ trips: waiting.current ?? known.current, closed: knownClosed.current }),
    [],
  );
  const setTrips = useCallback((change: ListedTrip[] | ((current: ListedTrip[]) => ListedTrip[])) => {
    known.current = typeof change === "function" ? change(known.current) : change;
    showTrips(known.current);
  }, []);

  const lock = useRef(false);
  const writes = useRef(0);
  const loading = useRef(false);
  const wanted = useRef<Scope>(undefined);
  const wake = useRef<(() => void) | undefined>(undefined);
  const lastLoad = useRef(-loadGap);
  const heard = useRef(new Map<string, number>());
  const signOuts = useRef(0);

  const refresh = useCallback(
    async (scope: Scope = "all") => {
      wanted.current = joined(wanted.current, scope);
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
        const asked = wanted.current!;
        wanted.current = undefined;
        lastLoad.current = performance.now();
        const before = writes.current;
        const loaded = await loadTripList(latestList, { only: idsOf(asked) }).catch(() => undefined);
        if (!loaded) {
          if (pause > 32_000) break;
          wanted.current = joined(wanted.current, asked);
          const wait = pause;
          await new Promise<void>((resolve) => {
            wake.current = resolve;
            // eslint-disable-next-line no-restricted-properties -- A failing server gets a pause between tries.
            window.setTimeout(resolve, wait);
          });
          wake.current = undefined;
          pause *= 2;
          continue;
        }
        if (visit !== signOuts.current) break;
        setClosed(loaded.closed);
        // A list that raced a save can miss a new trip. Ask again.
        if (locked() || writes.current !== before) wanted.current = joined(wanted.current, asked);
        else hold(loaded.trips);
      }
      loading.current = false;
    },
    [hold, latestList, setClosed],
  );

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
  }, [setClosed, setTrips]);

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
    const tellInterest: InterestListener = (...change) =>
      interestListeners.current.forEach((listener) => listener(...change));
    const stop = watchTrips(
      accountId,
      (signal) => {
        if (signal.event === "photo") return setPhotoSignal((n) => n + 1);
        if (signal.event === "interest")
          return tellInterest(signal.activity ? only(signal.activity) : "all", signal.trip);
        const { trip, revision } = signal;
        if (lock.current && revision !== null)
          return void heard.current.set(trip, Math.max(revision, heard.current.get(trip) ?? 0));
        const { trips, closed } = latestList();
        const listed = trips.find((c) => c.trip.id === trip);
        if (listed && revision !== null && listed.revision >= revision) return;
        void refresh(listed || closed.some((t) => t.id === trip) ? only(trip) : "all");
      },
      () => {
        void refresh();
        tellInterest("all");
        setPhotoSignal((n) => n + 1);
      },
    );
    return () => {
      stop();
      wanted.current = undefined;
      wake.current?.();
    };
  }, [accountId, latestList, refresh]);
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

  const onInterest = useCallback((listener: InterestListener) => {
    interestListeners.current.add(listener);
    return () => void interestListeners.current.delete(listener);
  }, []);

  async function openTrip(id: string): Promise<"opened" | "closed" | "gone"> {
    if (!openedTrip(id)) {
      const { trips: rows, closed } = await loadTripList(latestList, { only: [id], open: [id] });
      setClosed(closed);
      writes.current++;
      const opened = rows.find((c) => c.trip.id === id);
      const put = (list: ListedTrip[]) =>
        list.flatMap((c) => (c.trip.id !== id ? [c] : opened ? [laterOf(c, opened)] : []));
      if (waiting.current) hold(put(waiting.current));
      setTrips(put);
    }
    if (openedTrip(id)) return "opened";
    return knownClosed.current.some((t) => t.id === id) ? "closed" : "gone";
  }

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
    onInterest,
    photos,
    openedTrip,
    latest: (id: string) => openedTrip(id)?.trip,
    wrote: (saved?: CloudTrip) => {
      writes.current++;
      if (saved) known.current = known.current.map((c) => (c.trip.id === saved.trip.id ? saved : c));
      if (waiting.current) wanted.current = "all";
      hold(undefined);
    },
    begin: () => {
      lock.current = true;
    },
    settle: () => {
      lock.current = false;
      for (const [id, revision] of heard.current) {
        const listed = known.current.find((c) => c.trip.id === id);
        if (!listed) wanted.current = "all";
        else if (listed.revision < revision) wanted.current = joined(wanted.current, only(id));
      }
      heard.current.clear();
      if (wanted.current) void refresh(wanted.current);
    },
    apply: (rows: ListedTrip[]) => {
      setTrips((current) => adopt(current, rows));
      setLoadedAt(Date.now());
      hold(rows === incoming && waiting.current !== rows ? waiting.current : undefined);
    },
    hold,
    reload: async (request?: TripRequest) => {
      const { trips: rows, closed } = await loadTripList(latestList, request);
      setClosed(closed);
      writes.current++;
      return rows;
    },
    openTrip,
    openAnother: async (id: string) => {
      for (const { trip } of known.current)
        if (trip.id !== id && (await openTrip(trip.id)) === "opened") return trip.id;
    },
  };
}
