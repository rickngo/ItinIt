import {
  type ActivityId,
  type ItemId,
  byId,
  type Category,
  type ItemDraft,
  type SavedActivity,
  type TimedLeg,
  type TimedVisit,
  type Trip,
  newRow,
  regionNames,
  sameName,
} from "../model";

export const timedLists = ["visits", "separatePlans"] as const;

export const clean = (s?: string) => s?.trim() || "";

export const knownRegion = (t: Trip, name?: string) =>
  regionNames(t).find((known) => sameName(known, name)) ?? (clean(name) || undefined);

export function removePlacement(t: Trip, id: ItemId) {
  t.dayIdeas = t.dayIdeas.filter((r) => r.id !== id);
  t.visits = t.visits.filter((r) => r.id !== id);
  t.stays = t.stays.filter((r) => r.id !== id);
}

export const isQuickItem = (t: Trip, { plan }: TimedVisit) =>
  plan.kind === "activity" && !!t.activities.find((a) => a.id === plan.activityId)?.itineraryOnly;

export function dropQuickItems(t: Trip) {
  const placed = new Set([
    ...t.dayIdeas.map((idea) => idea.activityId),
    ...t.visits.map(({ plan }) => plan.kind === "activity" && plan.activityId),
  ]);
  t.activities = t.activities.filter((a) => !a.itineraryOnly || placed.has(a.id));
}

export function activityForCopy(t: Trip, id: ActivityId) {
  const activity = t.activities.find((a) => a.id === id);
  if (!activity?.itineraryOnly) return id;
  const copy = { ...activity, ...newRow(t) };
  t.activities.push(copy);
  return copy.id;
}

export function planForCopy(t: Trip, plan: TimedVisit["plan"]): TimedVisit["plan"] {
  return plan.kind === "activity" ? { ...plan, activityId: activityForCopy(t, plan.activityId) } : plan;
}

export function copyVisit(t: Trip, visit: TimedVisit) {
  const copy = { ...structuredClone(visit), ...newRow(t), bookings: [], plan: planForCopy(t, visit.plan) };
  delete copy.attendance;
  t.visits.push(copy);
  return copy;
}

export function rememberConfirmation(plan: TimedVisit | TimedLeg) {
  for (const booking of "bookings" in plan ? plan.bookings : [plan.booking])
    if (booking) booking.ticketTime ??= structuredClone(plan.time);
}

export function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => JSON.stringify(k) + ":" + stable(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}

/** In the order of the database, which goes by character and not by language. */
export const sortById = <T extends { id: string }>(rows: T[]) =>
  rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

export function sameRecord(a: object, b: object) {
  return stable({ ...a, revision: 0 }) === stable({ ...b, revision: 0 });
}

export function changedRecords<T extends { id: string }>(before: T[], after: T[]) {
  const prior = byId(before);
  const ids = new Set<T["id"]>();
  for (const r of after) {
    const old = prior.get(r.id);
    if (!old || !sameRecord(old, r)) ids.add(r.id);
    prior.delete(r.id);
  }
  for (const { id } of prior.values()) ids.add(id);
  return ids;
}

/** Transport is saved with its legs, never as an activity. */
export function savedKind(category: Category): SavedActivity["kind"] {
  if (category === "transport") throw Error("Transport has legs and can’t be saved as an activity.");
  return category;
}

export function activityFields(t: Trip, draft: ItemDraft) {
  return {
    name: draft.title.trim(),
    kind: savedKind(draft.category),
    subcategory: draft.subcategory || undefined,
    policyIn: draft.policyIn || undefined,
    policyOut: draft.policyOut || undefined,
    nightlyPrice: draft.nightlyPrice,
    cancellationPolicy: clean(draft.cancellationPolicy) || undefined,
    subRegion: clean(draft.subRegion) || undefined,
    suggestedDuration: draft.suggestedDuration,
    itineraryOnly: draft.itineraryOnly,
    address: clean(draft.location),
    website: clean(draft.url),
    notes: clean(draft.activityNotes),
    region: knownRegion(t, draft.region),
  };
}
