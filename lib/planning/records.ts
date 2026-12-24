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

export function copyVisit(t: Trip, visit: TimedVisit) {
  const copy = { ...structuredClone(visit), ...newRow(t), bookings: [] };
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
    address: clean(draft.location),
    website: clean(draft.url),
    notes: clean(draft.activityNotes),
    regionId: clean(draft.region) ? findOrAddRegion(t, draft.region!) : null,
  };
}
