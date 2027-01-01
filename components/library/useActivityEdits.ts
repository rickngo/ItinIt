import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPause } from "../ui/timers";
import { attempt } from "../ui/attempt";
import {
  type ActivityId,
  type TripId,
  type Category,
  type ItemDraft,
  libraryItem,
  MAX_SUGGESTED_DURATION,
  type NightlyPrice,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { applyItem, EditConflict } from "@/lib/planning";
import { CloudConflictError, isFinal } from "@/lib/cloud";
import { isWebsite } from "@/lib/website";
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
  policyIn: "Check-in from",
  policyOut: "Checkout by",
  nightlyAmount: "Price per night",
  nightlyCurrency: "Currency",
  nightlyFees: "Taxes and fees",
  cancellationPolicy: "Cancellation policy",
};
export type Field = keyof typeof labels;
export type Values = Record<Field, string>;

const fields = (trip: Trip, activity: SavedActivity) => itemValues(libraryItem(trip, activity));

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
    nightlyAmount: item.nightlyPrice ? String(item.nightlyPrice.amount) : "",
    nightlyCurrency: item.nightlyPrice?.currency ?? "",
    nightlyFees: item.nightlyPrice?.fees ?? "unknown",
    cancellationPolicy: item.cancellationPolicy ?? "",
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
  id: ActivityId;
  revision: number;
  changes: Partial<Values>;
  due: number;
  error?: string;
  conflict?: boolean;
  final?: boolean;
};

export function problemWith(kind: Category, v: Values, changes: Partial<Values> = v): FieldError | undefined {
  if (changes.title !== undefined && !v.title.trim())
    return new FieldError(
      "title",
      kind === "stay" ? "Enter a name for the place to stay." : "Enter an activity name.",
    );
  const duration = v.duration ? Number(v.duration) : undefined;
  if (
    duration !== undefined &&
    (!Number.isInteger(duration) || duration < 1 || duration > MAX_SUGGESTED_DURATION)
  )
    return new FieldError("duration", "Usual duration must be 1 to 1,439 whole minutes.");
  const url = changes.url?.trim();
  if (url && !isWebsite(url)) return new FieldError("url", "Start the website with https:// or http://.");
  if (
    changes.nightlyAmount !== undefined ||
    changes.nightlyCurrency !== undefined ||
    changes.nightlyFees !== undefined
  ) {
    const amount = v.nightlyAmount.trim();
    if (amount) {
      const price = Number(amount);
      if (!(price >= 0) || price >= 1e12) return new FieldError("nightlyAmount", "Enter a price.");
      if (!/^[A-Z]{3}$/.test(v.nightlyCurrency.trim()))
        return new FieldError("nightlyCurrency", "Enter a three-letter currency, such as JPY.");
    }
  }
}

export const feeKind = (value: string): NightlyPrice["fees"] =>
  value === "included" || value === "extra" ? value : "unknown";

export function valuesToItem({
  duration,
  category,
  subcategory,
  nightlyAmount,
  nightlyCurrency,
  nightlyFees,
  cancellationPolicy,
  ...values
}: Values) {
  const kind: Category = category === "stay" || category === "food" ? category : "activity";
  const amount = nightlyAmount.trim();
  const fees = feeKind(nightlyFees);
  return {
    ...values,
    category: kind,
    subcategory: subcategory || undefined,
    suggestedDuration: duration ? Number(duration) : undefined,
    nightlyPrice: amount ? { amount: Number(amount), currency: nightlyCurrency.trim(), fees } : undefined,
    cancellationPolicy: cancellationPolicy.trim() || undefined,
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

  const send = useEffectEvent(async (sent: Draft) => {
    const { id, changes } = sent;
    const keep = async () => {
      const a = find(id);
      if (!a || a.revision !== sent.revision) throw new EditConflict();
      const before = fields(trip, a);
      const edited = applyFields(trip, a, changes);
      const changed = (Object.keys(changes) as Field[]).filter((f) => changes[f] !== before[f]);
      const saved = changed.length ? await save(edited) : trip;
      const revision = saved.activities.find((row) => row.id === id)?.revision ?? a.revision;
      replace(id, (current) => {
        if (!current || sent === current) return;
        const remaining = { ...current.changes };
        for (const f of Object.keys(changes) as Field[]) if (remaining[f] === changes[f]) delete remaining[f];
        if (Object.keys(remaining).length) return { ...current, revision, changes: remaining };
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
    savedValues: (a: SavedActivity) => fields(trip, a),
    values: (a: SavedActivity) => ({ ...fields(trip, a), ...draft(a.id)?.changes }),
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
