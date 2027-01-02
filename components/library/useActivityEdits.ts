import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPause } from "../ui/timers";
import { attempt } from "../ui/attempt";
import type { ActivityId, TripId, SavedActivity, Trip } from "@/lib/model";
import { EditConflict } from "@/lib/planning";
import { CloudConflictError, isFinal } from "@/lib/cloud";
import { message } from "../ui/message";
import { applyFields, type Field, FieldError, savedValues, type Values, withSettled } from "./activityValues";
import { keysOf } from "@/lib/keysOf";

type Draft = {
  invalid?: Field;
  id: ActivityId;
  revision: number;
  changes: Partial<Values>;
  due: number;
  unfinished: Field[];
  error?: string;
  conflict?: boolean;
  final?: boolean;
};

const finished = ({ changes, unfinished }: Pick<Draft, "changes" | "unfinished">): Partial<Values> =>
  Object.fromEntries(Object.entries(changes).filter(([field]) => !unfinished.some((f) => f === field)));

export type ActivityEdits = ReturnType<typeof useActivityEdits>;
export function useActivityEdits(trip: Trip, busy: boolean, save: (next: Trip) => Promise<Trip>) {
  const [pending, setPending] = useState<Record<string, Draft>>({});
  const sending = useRef(false);
  const key = (id: ActivityId) => JSON.stringify([trip.id, id]);
  const draft = (id: ActivityId) => pending[key(id)];
  const find = (id: ActivityId) => trip.activities.find((a) => a.id === id);
  const drafts = Object.values(pending).filter((d) => draft(d.id) === d);
  const next = drafts.filter((d) => !d.error && d.due < Infinity).sort((a, b) => a.due - b.due)[0];

  function replace(id: ActivityId, update: (prev?: Draft) => Draft | undefined) {
    setPending((current) => {
      const copy = { ...current };
      const value = update(copy[key(id)]);
      if (value) copy[key(id)] = value;
      else delete copy[key(id)];
      return copy;
    });
  }

  function change(a: SavedActivity, changes: Partial<Values>, complete = false) {
    const fields = keysOf(changes);
    const typingArea = !complete && fields.every((field) => field === "region" || field === "subRegion");
    const saved = savedValues(a);
    const due = Date.now() + (complete ? 0 : 480);
    replace(a.id, (previous) => ({
      id: a.id,
      revision: previous?.revision ?? a.revision,
      changes: {
        ...previous?.changes,
        ...withSettled(changes, { ...saved, ...previous?.changes }, saved),
      },
      due: typingArea ? (previous?.due ?? Infinity) : due,
      unfinished: [
        ...(previous?.unfinished ?? []).filter((field) => !fields.includes(field)),
        ...(typingArea ? fields : []),
      ],
      ...(previous?.conflict ? { conflict: true, error: previous.error } : {}),
    }));
  }

  const send = useEffectEvent(async (sent: Draft) => {
    const { id } = sent;
    const changes = finished(sent);
    const keep = async () => {
      const a = find(id);
      if (!a || a.revision !== sent.revision) throw new EditConflict();
      const before = savedValues(a);
      const edited = applyFields(trip, a, changes);
      const changed = keysOf(changes).filter((f) => changes[f] !== before[f]);
      const saved = changed.length ? await save(edited) : trip;
      const revision = saved.activities.find((row) => row.id === id)?.revision ?? a.revision;
      replace(id, (current) => {
        if (!current) return;
        const remaining = { ...current.changes };
        for (const f of keysOf(changes)) if (remaining[f] === changes[f]) delete remaining[f];
        const left = { ...current, revision, changes: remaining };
        if (keysOf(finished(left)).length) return left;
        if (keysOf(remaining).length) return { ...left, due: Infinity };
      });
    };
    const failed = (error: unknown) =>
      replace(
        id,
        (current) =>
          current && {
            ...current,
            error: message(error, "Couldn’t save activity."),
            invalid: error instanceof FieldError ? error.field : undefined,
            conflict: error instanceof EditConflict || error instanceof CloudConflictError,
            final: isFinal(error),
          },
      );
    sending.current = true;
    await attempt(keep, { failed, done: () => (sending.current = false) });
  });
  useEffect(() => {
    if (!next || busy || sending.current) return;
    const typing = createPause();
    typing.start(() => void send(next), Math.max(0, next.due - Date.now()));
    return typing.stop;
  }, [next, busy]);

  return {
    hasPending: Object.keys(pending).length > 0,
    find,
    draft,
    drafts,
    change,
    savedValues,
    values: (a: SavedActivity) => ({ ...savedValues(a), ...draft(a.id)?.changes }),
    discard: (id: ActivityId) => replace(id, () => undefined),
    forget: (tripId: TripId) =>
      setPending((all) =>
        Object.fromEntries(Object.entries(all).filter(([k]) => (JSON.parse(k) as string[])[0] !== tripId)),
      ),
    retry: (a: SavedActivity) =>
      replace(
        a.id,
        (d) =>
          d && {
            ...d,
            revision: a.revision,
            error: undefined,
            conflict: false,
            due: 0,
          },
      ),
  };
}
