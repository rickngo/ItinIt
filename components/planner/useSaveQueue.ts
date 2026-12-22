import { useRef, useState } from "react";
import type { Trip } from "@/lib/model";
import type { TripsStore } from "../trips/useTrips";

/** An edit made while an earlier one was still saving. It built on that edit, so it isn't sent without it. */
export class EarlierEditError extends Error {
  constructor() {
    super("An earlier change wasn’t saved.");
    this.name = "EarlierEditError";
  }
}

/**
 * Sends one write at a time, in the order they were made. A background write shows its plan
 * right away and leaves the planner usable. When one fails, the trip goes back to what was
 * last saved, and the edits waiting behind it fail with an EarlierEditError.
 */
export function useSaveQueue({ begin, latest, settle }: Pick<TripsStore, "begin" | "latest" | "settle">) {
  const [ahead, setAhead] = useState<Record<string, Trip>>({});
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const queue = useRef({
    size: 0,
    foreground: false,
    last: Promise.resolve(),
    failures: {} as Record<string, number>,
    ahead: {} as Record<string, Trip>,
  });

  function show(id: string, trip?: Trip) {
    const { [id]: _, ...rest } = queue.current.ahead;
    queue.current.ahead = trip ? { ...rest, [id]: trip } : rest;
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
    setWriting(true);
    if (plan) show(id, plan);
    try {
      await before;
      if (q.failures[id] !== failures) throw new EarlierEditError();
      return await write();
    } catch (e) {
      if (q.failures[id] === failures) {
        q.failures[id] = (failures ?? 0) + 1;
        show(id);
      }
      throw e;
    } finally {
      q.size--;
      if (!background) {
        q.foreground = false;
        setBusy(false);
      }
      if (!q.size) {
        q.ahead = {};
        setAhead(q.ahead);
        setWriting(false);
        settle();
      }
      release();
    }
  }

  return {
    run,
    /** A dialog is waiting for its save. */
    busy,
    /** Any save is on its way, also in the background. */
    writing,
    shown: (trip: Trip) => ahead[trip.id] ?? trip,
    /** What the next edit builds on, also between an edit and the next render. */
    current: (trip: Trip) => queue.current.ahead[trip.id] ?? latest(trip.id) ?? trip,
  };
}
