/** Small helpers that several kinds of edit share. */
import { type Collection, type ItemDraft, type TimedVisit, type Trip, newRow } from "../model";

export const timedCollections = ["visits", "splits"] as const;

export const clean = (s?: string) => s?.trim() || "";

/** The ID of the region with this name, added to the trip if it is new. */
export function findOrAddRegion(t: Trip, name: string) {
  const existing = t.regions.find((r) => r.name.toLowerCase() === name.trim().toLowerCase());
  if (existing) return existing.id;
  const row = { ...newRow(t), name: name.trim() };
  t.regions.push(row);
  return row.id;
}

export function removePlacement(t: Trip, id: string) {
  t.dayIdeas = t.dayIdeas.filter((r) => r.id !== id);
  t.visits = t.visits.filter((r) => r.id !== id);
  t.stays = t.stays.filter((r) => r.id !== id);
}

/** Whether a visit would be lost, not just unplanned, without its place on the itinerary. */
export const isQuickItem = (t: Trip, { plan }: TimedVisit) =>
  plan.kind === "activity" && !!t.activities.find((a) => a.id === plan.activityId)?.itineraryOnly;

/** Deletes the quick items that are no longer on the itinerary. */
export function dropQuickItems(t: Trip) {
  const placed = new Set([
    ...t.dayIdeas.map((idea) => idea.activityId),
    ...t.visits.map(({ plan }) => plan.kind === "activity" && plan.activityId),
  ]);
  t.activities = t.activities.filter((a) => !a.itineraryOnly || placed.has(a.id));
}

/** The activity for a copy of a plan. A quick item belongs to one plan, so its copy gets its own. */
export function activityForCopy(t: Trip, id: string) {
  const activity = t.activities.find((a) => a.id === id);
  if (!activity?.itineraryOnly) return id;
  const copy = { ...activity, ...newRow(t) };
  t.activities.push(copy);
  return copy.id;
}

/** The plan of a visit, for a copy of it. */
export function planForCopy(t: Trip, plan: TimedVisit["plan"]): TimedVisit["plan"] {
  return plan.kind === "activity" ? { ...plan, activityId: activityForCopy(t, plan.activityId) } : plan;
}

export function copyVisit(t: Trip, visit: TimedVisit) {
  const copy = { ...structuredClone(visit), ...newRow(t), bookings: [], plan: planForCopy(t, visit.plan) };
  delete copy.attendance;
  delete copy.flightTime;
  t.visits.push(copy);
  return copy;
}

export function rememberConfirmation(visit: TimedVisit) {
  if (!visit.flightTime)
    for (const booking of visit.bookings) booking.ticketTime ??= structuredClone(visit.time);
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

export type RecordRow = Trip[Collection][number];

export function sameRecord(a: RecordRow, b: RecordRow) {
  return stable({ ...a, revision: 0 }) === stable({ ...b, revision: 0 });
}

export function changedRecords<T extends RecordRow>(before: T[], after: T[]) {
  const prior = new Map(before.map((r) => [r.id, r]));
  const ids = new Set<string>();
  for (const r of after) {
    const old = prior.get(r.id);
    if (!old || !sameRecord(old, r)) ids.add(r.id);
    prior.delete(r.id);
  }
  return new Set([...ids, ...prior.keys()]);
}

/** What an entry says about its activity itself, as the activity keeps it. Adds a new region to the trip. */
export function activityFields(t: Trip, draft: ItemDraft) {
  return {
    name: draft.title.trim(),
    kind: draft.category,
    subcategory: draft.subcategory || undefined,
    policyIn: draft.policyIn || undefined,
    policyOut: draft.policyOut || undefined,
    subRegion: clean(draft.subRegion) || undefined,
    suggestedDuration: draft.suggestedDuration,
    itineraryOnly: draft.itineraryOnly,
    address: clean(draft.location),
    website: clean(draft.url),
    notes: clean(draft.activityNotes),
    regionId: clean(draft.region) ? findOrAddRegion(t, draft.region!) : null,
  };
}
