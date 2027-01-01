import { byId, applyTravelClock, travelClock, type TravelClock, type Trip, type RecordRow } from "../model";
import { sameRecord, stable, timedLists } from "./records";
import { sure } from "../sure";

export type Edits = { base: Trip; next: Trip; latest: Trip };

const sameClock = (a: Trip, b: Trip) => stable(travelClock(a)) === stable(travelClock(b));

function onClock(trip: Trip, clock: TravelClock) {
  const moved = structuredClone(trip);
  applyTravelClock(moved, clock);
  return moved;
}

/**
 * New transport can change the time zone of every plan after it, at the same hours. Putting the
 * edits on the clock of the latest trip leaves only what somebody really changed.
 */
export function onLatestClock(edits: Edits): Edits {
  const { base, next, latest } = edits;
  if (sameClock(base, next) && sameClock(base, latest)) return edits;
  const clock = travelClock(latest);
  const before = onClock(base, clock);
  const after = onClock(next, clock);
  const onlyMoved = onClock(base, travelClock(next));
  for (const key of timedLists) {
    const current = byId<RecordRow>(latest[key]);
    for (const row of before[key]) {
      const saved = current.get(row.id);
      if (saved && sameRecord(row, saved)) row.revision = saved.revision;
    }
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

export function settleClock(result: Trip, latest: Trip) {
  if (sameClock(result, latest)) return;
  applyTravelClock(result);
  for (const key of timedLists) {
    const saved = byId<RecordRow>(latest[key]);
    for (const row of result[key]) {
      const old = saved.get(row.id);
      if (old && old.revision === row.revision && !sameRecord(old, row)) row.revision++;
    }
  }
}
