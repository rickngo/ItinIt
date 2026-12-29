import { useRef, useState } from "react";
import { attempt } from "@/lib/attempt";
import type { Trip } from "@/lib/model";
import type { TripsStore } from "../../trips/useTrips";

export class EarlierEditError extends Error {
  constructor() {
    super("An earlier change wasn’t saved.");
    this.name = "EarlierEditError";
  }
}

export function useSaveQueue({ begin, latest, settle }: Pick<TripsStore, "begin" | "latest" | "settle">) {
  const [ahead, setAhead] = useState<Record<string, Trip>>({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const queue = useRef({
    size: 0,
    foreground: false,
    last: Promise.resolve(),
    failures: {} as Record<string, number>,
    ahead: {} as Record<string, Trip>,
  });

  function show(id: string, trip?: Trip) {
    const next = { ...queue.current.ahead };
    if (trip) next[id] = trip;
    else delete next[id];
    queue.current.ahead = next;
    setAhead(queue.current.ahead);
  }

  async function run<T>(id: string, write: () => Promise<T>, background: boolean, plan?: Trip): Promise<T> {
    const q = queue.current;
    if (!background) {
      if (q.foreground) throw Error("Please wait for the current change to finish.");
      q.foreground = true;
      setBusy(true);
    }
    const before = q.last;
    const failures = q.failures[id];
    let release = () => {};
    q.last = new Promise((resolve) => (release = resolve));
    q.size++;
    begin();
    setPending(true);
    if (plan) show(id, plan);
    return attempt(
      async () => {
        await before;
        if (q.failures[id] !== failures) throw new EarlierEditError();
        return write();
      },
      {
        failed: (e) => {
          if (q.failures[id] === failures) {
            q.failures[id] = (failures ?? 0) + 1;
            show(id);
          }
          throw e;
        },
        done: () => {
          q.size--;
          if (!background) {
            q.foreground = false;
            setBusy(false);
          }
          if (!q.size) {
            q.ahead = {};
            setAhead(q.ahead);
            setPending(false);
            settle();
          }
          release();
        },
      },
    );
  }

  return {
    run,
    busy,
    pending,
    shown: (trip: Trip) => ahead[trip.id] ?? trip,
    current: (trip: Trip) => queue.current.ahead[trip.id] ?? latest(trip.id) ?? trip,
  };
}
