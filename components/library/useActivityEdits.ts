import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type Category,
  type ItemDraft,
  libraryItem,
  MAX_SUGGESTED_DURATION,
  reusableActivities,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { applyItem, EditConflict } from "@/lib/planning";
import { CloudConflictError } from "@/lib/cloud";
import { message } from "../ui/message";

export const labels = {
  title: "Name",
  region: "Region",
  subRegion: "Subregion",
  category: "Category",
  subcategory: "Subcategory",
  duration: "Usual duration",
  location: "Address",
  activityNotes: "Notes",
  url: "Website",
  policyIn: "Hotel check-in",
  policyOut: "Hotel checkout",
};
export type Field = keyof typeof labels;
export type Values = Record<Field, string>;

const fields = (trip: Trip, activity: SavedActivity) => itemValues(libraryItem(trip, activity));

/** What an entry holds, as the fields show it. */
export function itemValues(item: ItemDraft): Values {
  return {
    title: item.title,
    region: item.region || "",
    subRegion: item.subRegion || "",
    category: item.category,
    subcategory: item.subcategory || "",
    duration: item.suggestedDuration?.toString() || "",
    location: item.location,
    url: item.url,
    policyIn: item.policyIn ?? "",
    policyOut: item.policyOut ?? "",
    activityNotes: item.activityNotes || "",
  };
}

class FieldError extends Error {
  constructor(
    readonly field: Field,
    message: string,
  ) {
    super(message);
  }
}

type Draft = {
  invalid?: Field;
  id: string;
  revision: number;
  changes: Partial<Values>;
  due: number;
  error?: string;
  conflict?: boolean;
};
type Receipt = {
  tripId: string;
  id: string;
  revision: number;
  message: string;
};

/** What is wrong with these values, before anything is saved. */
export function problemWith(kind: Category, v: Values, changes: Partial<Values> = v): FieldError | undefined {
  if (!v.title.trim())
    return new FieldError("title", kind === "hotel" ? "Enter a hotel name." : "Enter an activity name.");
  const duration = v.duration ? Number(v.duration) : undefined;
  if (
    duration !== undefined &&
    (!Number.isInteger(duration) || duration < 1 || duration > MAX_SUGGESTED_DURATION)
  )
    return new FieldError("duration", "Usual duration must be 1 to 1,439 whole minutes.");
  const url = changes.url?.trim();
  if (url && (!URL.canParse(url) || !/^https?:\/\//i.test(url)))
    return new FieldError("url", "Start the website with https:// or http://.");
}

/** The values as an entry holds them. */
export function valuesToItem({ duration, category, subcategory, ...values }: Values) {
  const kind: Category = category === "hotel" || category === "food" ? category : "activity";
  return {
    ...values,
    category: kind,
    subcategory: subcategory || undefined,
    suggestedDuration: duration ? Number(duration) : undefined,
  };
}

function applyFields(trip: Trip, activity: SavedActivity, changes: Partial<Values>) {
  const v = { ...fields(trip, activity), ...changes };
  const problem = problemWith(activity.kind, v, changes);
  if (problem) throw problem;
  return applyItem(trip, { ...libraryItem(trip, activity), ...valuesToItem(v) });
}

export type ActivityEdits = ReturnType<typeof useActivityEdits>;
export function useActivityEdits(trip: Trip, busy: boolean, save: (next: Trip) => Promise<Trip>) {
  const [pending, setPending] = useState<Record<string, Draft>>({});
  const [receipt, setReceipt] = useState<Receipt>();
  const sending = useRef(false);
  const key = (id: string) => JSON.stringify([trip.id, id]);
  const draft = (id: string) => pending[key(id)];
  const all = [...trip.activities, ...reusableActivities(trip)];
  const find = (id: string) => all.find((a) => a.id === id);
  const drafts = Object.values(pending).filter((d) => draft(d.id) === d);
  const next = drafts.filter((d) => !d.error && d.due < Infinity).sort((a, b) => a.due - b.due)[0];

  function replace(id: string, update: (prev?: Draft) => Draft | undefined) {
    setPending((current) => {
      const copy = { ...current };
      const value = update(copy[key(id)]);
      if (value) copy[key(id)] = value;
      else delete copy[key(id)];
      return copy;
    });
  }

  /**
   * Saves after a pause in typing, or right away when the value is complete. Half a region's name
   * would become a region of its own, so that waits until it is complete.
   */
  function change(a: SavedActivity, field: Field, value: string, complete = false) {
    const area = field === "region" || field === "subRegion";
    const due = complete ? Date.now() : area ? Infinity : Date.now() + 480;
    replace(a.id, (previous) => ({
      id: a.id,
      revision: previous?.revision ?? a.revision,
      changes: {
        ...previous?.changes,
        [field]: value,
        ...(field === "category" ? { subcategory: "" } : {}),
      },
      due,
      ...(previous?.conflict ? { conflict: true, error: previous.error } : {}),
    }));
  }

  // Only one writer at a time. Keep keystrokes made while a cloud write was in flight.
  const send = useEffectEvent(async (sent: Draft) => {
    const { id, changes } = sent;
    sending.current = true;
    try {
      const a = find(id);
      if (!a || a.revision !== sent.revision) throw new EditConflict();
      const before = fields(trip, a);
      const edited = applyFields(trip, a, changes);
      const changed = (Object.keys(changes) as Field[]).filter((f) => changes[f] !== before[f]);
      const saved = changed.length ? await save(edited) : trip;
      const revision = saved.activities.find((row) => row.id === id)?.revision ?? a.revision;
      if (changed.length)
        setReceipt({
          tripId: trip.id,
          id,
          revision,
          message: changed.map((f) => labels[f]).join(", ") + " saved",
        });
      replace(id, (current) => {
        if (!current || sent === current) return;
        const remaining = { ...current.changes };
        for (const f of Object.keys(changes) as Field[]) if (remaining[f] === changes[f]) delete remaining[f];
        if (Object.keys(remaining).length) return { ...current, revision, changes: remaining };
      });
    } catch (error) {
      replace(
        id,
        (current) =>
          current && {
            ...current,
            error: message(error, "Couldn’t save activity."),
            invalid: error instanceof FieldError ? error.field : undefined,
            conflict: error instanceof EditConflict || error instanceof CloudConflictError,
          },
      );
    } finally {
      sending.current = false;
    }
  });
  useEffect(() => {
    if (!next || busy || sending.current) return;
    const timer = window.setTimeout(() => void send(next), Math.max(0, next.due - Date.now()));
    return () => window.clearTimeout(timer);
  }, [next, busy]);

  return {
    hasPending: Object.keys(pending).length > 0,
    find,
    draft,
    drafts,
    change,
    receipt:
      receipt?.tripId === trip.id && find(receipt.id)?.revision === receipt.revision ? receipt : undefined,
    savedValues: (a: SavedActivity) => fields(trip, a),
    values: (a: SavedActivity) => ({ ...fields(trip, a), ...draft(a.id)?.changes }),
    discard: (id: string) => replace(id, () => undefined),
    forget: (tripId: string) =>
      setPending((all) =>
        Object.fromEntries(Object.entries(all).filter(([k]) => JSON.parse(k)[0] !== tripId)),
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
