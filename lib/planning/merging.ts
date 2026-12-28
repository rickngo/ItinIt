import { type Collection, collections, type Trip, validateTrip, visitPath } from "../model";
import { shareVisit } from "./attendance";
import { tripDetailKeys } from "./clocks";
import { joinModes } from "./joinModes";
import {
  clockConflict,
  journeyConflict,
  newOverlap,
  parentConflict,
  peopleConflict,
  reviewIsStale,
} from "./mergeConflicts";
import { type Edits, onLatestClock, settleClock } from "./oneClock";
import { changedRecords, type RecordRow, sameRecord, stable } from "./records";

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
  for (const visit of result.visits) if (visit.pathId && !visitPath(result, visit)) shareVisit(visit);
  settleClock(result, latest);
  validateTrip(result);
  return result;
}

export function foreseeEdit(base: Trip, next: Trip, latest: Trip, reviewed?: string[]): Trip {
  const result = mergeEdit(base, next, latest, reviewed);
  // The database returns these by ID. Use its order now, so that nothing moves when the reply arrives.
  for (const key of ["activities", "dayIdeas", "visits", "stays"] as const)
    if (result[key].length !== latest[key].length) result[key].sort((a, b) => a.id.localeCompare(b.id));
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
  if (
    reviewIsStale(edits, reviewed) ||
    peopleConflict(edits) ||
    journeyConflict(edits) ||
    parentConflict(edits)
  )
    throw new EditConflict();
  const result = structuredClone(latest);
  for (const key of tripDetailKeys) {
    if (base[key] === next[key]) continue;
    if (base[key] !== latest[key]) throw new EditConflict();
    result[key] = next[key];
  }
  const joined = { base: edits.base, next: joinModes(edits) };
  for (const key of collections) mergeRows(joined, key, result[key]);
  keepHours(result, latest);
  validateTrip(result);
  if (newOverlap(edits, result)) throw new EditConflict();
  return result;
}

/** An hour that a clock change skips in the other time zone can't be kept, so the traveler decides. */
function orConflict<T>(settle: () => T): T {
  try {
    return settle();
  } catch {
    throw new EditConflict();
  }
}
const comparable = (edits: Edits) => orConflict(() => onLatestClock(edits));
const keepHours = (result: Trip, latest: Trip) => orConflict(() => settleClock(result, latest));

function mergeRows({ base, next }: { base: Trip; next: Trip }, key: Collection, rows: RecordRow[]) {
  for (const previous of base[key]) {
    const edited = next[key].find((row) => row.id === previous.id);
    if (edited && sameRecord(previous, edited)) continue;
    const index = rows.findIndex((row) => row.id === previous.id);
    const current = rows[index];
    if (!current || current.revision !== previous.revision || !sameRecord(current, previous))
      throw new EditConflict();
    if (edited) rows[index] = { ...edited, revision: previous.revision + 1 };
    else rows.splice(index, 1);
  }
  for (const added of next[key]) {
    if (base[key].some((row) => row.id === added.id)) continue;
    if (rows.some((row) => row.id === added.id)) throw new EditConflict();
    const prior = collections.flatMap((k): RecordRow[] => base[k]).find((row) => row.id === added.id);
    rows.push({ ...added, revision: prior ? prior.revision + 1 : 1 });
  }
}
