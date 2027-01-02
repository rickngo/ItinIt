import { byId, sameClock, travelClock, type Trip, type RecordRow } from "../model";
import { raiseRevisions, sameRecord, timedLists } from "./records";
import { onTravelClock } from "./travelClock";
import { sure } from "../sure";

export type Edits = { base: Trip; next: Trip; latest: Trip };

const onSameClock = (a: Trip, b: Trip) => sameClock(travelClock(a), travelClock(b));

export function onLatestClock(edits: Edits): Edits {
  const { base, next, latest } = edits;
  if (onSameClock(base, next) && onSameClock(base, latest)) return edits;
  const clock = travelClock(latest);
  const before = structuredClone(onTravelClock(base, clock));
  const after = structuredClone(onTravelClock(next, clock));
  const onlyMoved = onTravelClock(base, travelClock(next));
  for (const key of timedLists) {
    const current = byId<RecordRow>(latest[key]);
    for (const row of before[key]) row.revision = current.get(row.id)?.revision ?? row.revision;
    const [sent, moved, original] = [
      byId<RecordRow>(next[key]),
      byId<RecordRow>(onlyMoved[key]),
      byId<RecordRow>(before[key]),
    ];
    const rows: RecordRow[] = after[key];
    for (const [i, row] of rows.entries()) {
      const old = original.get(row.id);
      if (!old) continue;
      if (sameRecord(sure(sent.get(row.id)), sure(moved.get(row.id)))) rows[i] = structuredClone(old);
      else row.revision = old.revision;
    }
  }
  return { base: before, next: after, latest };
}

export function settleClock(result: Trip, latest: Trip): Trip {
  return onSameClock(result, latest) ? result : raiseRevisions(latest, onTravelClock(result), timedLists);
}
