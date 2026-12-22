/** Combining an edit with what others saved in the meantime. */
import {
  agendaItems,
  isTimed,
  type Collection,
  collections,
  flightLandings,
  timeOverlaps,
  type Trip,
  validateTrip,
} from "../model";
import { splitVisits } from "./attendance";
import { tripDetailKeys } from "./clocks";
import { changedRecords, type RecordRow, sameRecord, stable, timedCollections } from "./records";

export class EditConflict extends Error {
  constructor() {
    super("Someone else changed this too. Reopen it to see their version.");
  }
}

/** Everything one writer changed since `base`, laid over a newer trip where both changed the same records. */
export function keepMine(base: Trip, next: Trip, latest: Trip): Trip {
  const result = { ...structuredClone(latest) };
  for (const key of tripDetailKeys) if (base[key] !== next[key]) result[key] = next[key];
  for (const key of collections) {
    const rows = result[key] as RecordRow[];
    for (const id of changedRecords<RecordRow>(base[key], next[key])) {
      const mine = (next[key] as RecordRow[]).find((row) => row.id === id);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) {
        if (mine) rows.push(structuredClone(mine));
      } else if (mine) rows[index] = { ...structuredClone(mine), revision: rows[index]!.revision };
      else rows.splice(index, 1);
    }
  }
  validateTrip(result);
  return result;
}

/** The plan as the server will save it when nobody else has changed it, so that it can be shown before the reply. */
export function foreseeEdit(base: Trip, next: Trip, latest: Trip, reviewed?: string[]): Trip {
  const result = mergeEdit(base, next, latest, reviewed);
  // The database returns records by ID. Use its order now, so that nothing moves when the reply arrives.
  for (const key of collections)
    if (result[key].length !== latest[key].length) result[key].sort((a, b) => a.id.localeCompare(b.id));
  return result;
}

export const sameTrip = (a: Trip, b: Trip) => stable(a) === stable(b);

export function mergeEdit(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  // Ordinary saves may append guests. Deletion requires its own fresh review.
  if (
    base.travelers.some((t) => !next.travelers.some((n) => n.id === t.id && sameRecord(t, n))) ||
    (stable(base.travelers) !== stable(next.travelers) && stable(base.travelers) !== stable(latest.travelers))
  )
    throw new EditConflict();
  return mergeRecords(base, next, latest, reviewed);
}

export function mergeRecords(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  // Copies and carried records can depend on rows that the edit itself
  // doesn't write. Check them at the same boundary as the other revisions.
  if (reviewed.length) {
    const ids = new Set(reviewed);
    const snapshot = (trip: Trip) => {
      const dependencies = new Set(ids);
      for (const j of trip.journeys)
        if (j.legs.some((l) => ids.has(l.id))) {
          dependencies.add(j.id);
          j.legs.forEach((l) => dependencies.add(l.id));
        }
      for (const split of trip.splits)
        if (ids.has(split.id)) splitVisits(trip, split).forEach((v) => dependencies.add(v.id));
      for (const v of trip.visits) if (v.regionBlockId && ids.has(v.regionBlockId)) dependencies.add(v.id);
      for (const i of trip.dayIdeas)
        if (i.placement.kind === "region" && ids.has(i.placement.blockId)) dependencies.add(i.id);
      return collections.map((k) =>
        trip[k].filter((r) => dependencies.has(r.id)).sort((a, b) => a.id.localeCompare(b.id)),
      );
    };
    if (stable(snapshot(base)) !== stable(snapshot(latest))) throw new EditConflict();
  }
  if (base.id !== next.id || latest.id !== next.id) throw new EditConflict();
  const result = structuredClone(latest);
  if (base.timeZone !== latest.timeZone) throw new EditConflict();
  // A participant or period change can silently alter the scope of a visit
  // edit, even when the two edits touch different rows. Recheck that context.
  if ([base, next, latest].some((t) => t.journeys.length || t.splits.length || t.stays.length)) {
    const touched = <T extends { id: string }>(before: T[], after: T[]) => {
      const rows = new Map(after.map((r) => [r.id, r]));
      const changes: T[] = [];
      for (const row of before) {
        const edited = rows.get(row.id);
        if (!edited || stable(row) !== stable(edited)) {
          changes.push(row);
          if (edited) changes.push(edited);
        }
        rows.delete(row.id);
      }
      return changes.concat([...rows.values()]);
    };
    const conflicts = (groups: Trip, edits: Trip) => {
      const roster = touched(base.travelers, groups.travelers).length > 0;
      const periods = touched(base.splits, groups.splits);
      if (!roster && !periods.length) return false;
      if (
        roster &&
        (touched(base.splits, edits.splits).length ||
          touched(base.journeys, edits.journeys).length ||
          touched(base.stays, edits.stays).some((s) => !s.travelerIds && s.bookings.length))
      )
        return true;
      return touched(base.visits, edits.visits).some(
        (visit) => (roster && visit.bookings.length) || periods.some((s) => timeOverlaps(visit.time, s.time)),
      );
    };
    if (conflicts(next, latest) || conflicts(latest, next)) throw new EditConflict();
  }
  // A change to either end of a connection invalidates a stale layover or
  // passenger review, even when the two writers edited different visit rows.
  for (const journey of base.journeys) {
    const snapshot = (t: Trip) =>
      stable([
        t.journeys.find((j) => j.id === journey.id),
        journey.legs.map((l) => t.visits.find((v) => v.id === l.id)),
      ]);
    const original = snapshot(base);
    if (original !== snapshot(next) && original !== snapshot(latest)) throw new EditConflict();
  }
  const originalLandings = stable(flightLandings(base));
  const changesClock = originalLandings !== stable(flightLandings(next));
  const concurrentClock = originalLandings !== stable(flightLandings(latest));
  if (
    (changesClock && timedCollections.some((key) => stable(base[key]) !== stable(latest[key]))) ||
    (concurrentClock && timedCollections.some((key) => stable(base[key]) !== stable(next[key])))
  )
    throw new EditConflict();
  if (
    base.timeZone !== next.timeZone &&
    timedCollections.some((key) =>
      latest[key].some((record) => !base[key].some((previous) => previous.id === record.id)),
    )
  )
    throw new EditConflict();
  for (const key of tripDetailKeys) {
    if (base[key] === next[key]) continue;
    if (base[key] !== latest[key]) throw new EditConflict();
    result[key] = next[key];
  }
  for (const block of base.blocks) {
    const changed = next.blocks.find((b) => b.id === block.id);
    if (changed && changed.time.start.instant === block.time.start.instant) continue;
    const children = (t: Trip) =>
      t.visits
        .filter((v) => v.regionBlockId === block.id)
        .map((v) => [v.id, v.revision])
        .sort();
    if (stable(children(base)) !== stable(children(latest))) throw new EditConflict();
  }
  for (const key of collections) {
    const rows = result[key] as Trip[Collection][number][];
    for (const previous of base[key]) {
      const edited = next[key].find((r) => r.id === previous.id);
      if (edited && stable({ ...previous, revision: 0 }) === stable({ ...edited, revision: 0 })) continue;
      const index = rows.findIndex((r) => r.id === previous.id);
      const current = rows[index];
      if (!current || current.revision !== previous.revision || !sameRecord(current, previous))
        throw new EditConflict();
      if (edited) rows[index] = { ...edited, revision: previous.revision + 1 };
      else rows.splice(index, 1);
    }
    for (const added of next[key])
      if (!base[key].some((r) => r.id === added.id)) {
        if (rows.some((r) => r.id === added.id)) throw new EditConflict();
        const prior = collections
          .flatMap((k) => base[k] as Trip[Collection][number][])
          .find((r) => r.id === added.id);
        rows.push({ ...added, revision: prior ? prior.revision + 1 : 1 });
      }
  }
  validateTrip(result);
  // If another traveler filled the destination during review, the combined
  // plan needs a new overlap decision. Disjoint changes can still merge.
  if (
    timedCollections.some((k) => stable(base[k]) !== stable(latest[k])) &&
    timedCollections.some((k) => stable(base[k]) !== stable(next[k]))
  ) {
    const proposed = new Map(
      agendaItems(next)
        .filter(isTimed)
        .map((item) => [item.id, item.conflictIds]),
    );
    const moved = new Set([
      ...changedRecords(base.visits, next.visits),
      ...changedRecords(base.blocks, next.blocks),
    ]);
    for (const item of agendaItems(result).filter(isTimed))
      if (moved.has(item.id) && item.conflictIds.some((id) => !proposed.get(item.id)?.includes(id)))
        throw new EditConflict();
  }
  return result;
}
