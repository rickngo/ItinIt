import {
  recordsOf,
  byId,
  type RecordKind,
  recordKinds,
  SkippedHourError,
  type Trip,
  validateTrip,
  visitPath,
  type RecordRow,
} from "../model";
import { shareVisit } from "./attendance";
import { orderedById } from "./changes";
import { tripDetailKeys } from "./clocks";
import { joinModes } from "./joinModes";
import { clockConflict, newOverlap, parentConflict, peopleConflict, reviewIsStale } from "./mergeConflicts";
import { type Edits, onLatestClock, settleClock } from "./oneClock";
import { changedRecords, sameRecord, sortById, stable } from "./records";
import { sure } from "../sure";

export class EditConflict extends Error {
  constructor() {
    super("Someone else changed this too. Reopen it to see their version.");
  }
}

export function keepMine(from: Trip, to: Trip, latest: Trip): Trip {
  const edits = onLatestClock({ base: from, next: to, latest });
  const { base } = edits;
  const next = joinModes(edits);
  const result = { ...structuredClone(latest) };
  for (const key of tripDetailKeys) if (base[key] !== next[key]) result[key] = next[key];
  for (const key of recordKinds) {
    const rows = recordsOf(result, key);
    for (const id of changedRecords<RecordRow>(base[key], next[key])) {
      const mine = recordsOf(next, key).find((row) => row.id === id);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) {
        if (mine) rows.push(structuredClone(mine));
      } else if (mine) rows[index] = { ...structuredClone(mine), revision: sure(rows[index]).revision };
      else rows.splice(index, 1);
    }
  }
  const nights = changedRecords<RecordRow>(base.nightOverrides, next.nightOverrides);
  result.nightOverrides = result.nightOverrides.filter(
    (night) =>
      nights.has(night.id) ||
      !next.nightOverrides.some(
        (mine) => nights.has(mine.id) && mine.day === night.day && mine.travelerId === night.travelerId,
      ),
  );
  for (const visit of result.visits) if (visit.pathId && !visitPath(result, visit)) shareVisit(visit);
  const settled = settleClock(result, latest);
  validateTrip(settled);
  return settled;
}

export function foreseeEdit(base: Trip, next: Trip, latest: Trip, reviewed?: string[]): Trip {
  const result = mergeEdit(base, next, latest, reviewed);
  for (const key of orderedById) sortById<RecordRow>(result[key]);
  return result;
}

export const sameTrip = (a: Trip, b: Trip) => stable(a) === stable(b);

export function mergeEdit(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  if (
    base.travelers.some((t) => !next.travelers.some((n) => n.id === t.id && sameRecord(t, n))) ||
    (stable(base.travelers) !== stable(next.travelers) && stable(base.travelers) !== stable(latest.travelers))
  )
    throw new EditConflict();
  return mergeRecords(base, next, latest, reviewed);
}

export function mergeRecords(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  if (base.id !== next.id || latest.id !== next.id || clockConflict({ base, next, latest }))
    throw new EditConflict();
  const edits = comparable({ base, next, latest });
  if (reviewIsStale(edits, reviewed) || peopleConflict(edits) || parentConflict(edits))
    throw new EditConflict();
  const result = structuredClone(latest);
  for (const key of tripDetailKeys) {
    if (base[key] === next[key]) continue;
    if (base[key] !== latest[key]) throw new EditConflict();
    result[key] = next[key];
  }
  const joined = { base: edits.base, next: joinModes(edits) };
  for (const key of recordKinds) mergeRows(joined, key, result[key]);
  const settled = keepHours(result, latest);
  validateTogether(settled, next);
  if (newOverlap(edits, settled)) throw new EditConflict();
  return settled;
}

function validateTogether(merged: Trip, next: Trip) {
  try {
    validateTrip(merged);
  } catch {
    validateTrip(next);
    throw new EditConflict();
  }
}

function orConflict<T>(settle: () => T): T {
  try {
    return settle();
  } catch (e) {
    throw e instanceof SkippedHourError ? new EditConflict() : e;
  }
}
const comparable = (edits: Edits) => orConflict(() => onLatestClock(edits));
const keepHours = (result: Trip, latest: Trip) => orConflict(() => settleClock(result, latest));

function mergeRows({ base, next }: { base: Trip; next: Trip }, key: RecordKind, rows: RecordRow[]) {
  const edits = byId<RecordRow>(next[key]);
  const before = byId<RecordRow>(base[key]);
  const places = new Map(rows.map((row, i) => [row.id, i]));
  const removed = new Set<string>();
  for (const previous of base[key]) {
    const edited = edits.get(previous.id);
    if (edited && sameRecord(previous, edited)) continue;
    const index = places.get(previous.id);
    const current = index === undefined ? undefined : rows[index];
    if (
      index === undefined ||
      !current ||
      current.revision !== previous.revision ||
      !sameRecord(current, previous)
    )
      throw new EditConflict();
    if (edited) rows[index] = { ...edited, revision: previous.revision + 1 };
    else removed.add(previous.id);
  }
  if (removed.size) rows.splice(0, rows.length, ...rows.filter((row) => !removed.has(row.id)));
  for (const added of next[key]) {
    if (before.has(added.id)) continue;
    if (places.has(added.id)) throw new EditConflict();
    const prior = recordKinds.flatMap((k): RecordRow[] => base[k]).find((row) => row.id === added.id);
    rows.push({ ...added, revision: prior ? prior.revision + 1 : 1 });
  }
}
