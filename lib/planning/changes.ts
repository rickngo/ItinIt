import { z } from "zod";
import { byId, recordKinds, type RecordRow, type Trip } from "../model";
import { id } from "../model/ids";
import { tripSchema } from "../model/schema";
import { tripDetailKeys } from "./clocks";
import { changedRecords, sortById } from "./records";
import type { Edit } from "./ownEdits";

/** What turns one version of a trip into the next. Edits are sent in this form, and news comes in it. */
export const tripChange = z.object({
  details: tripSchema
    .pick({ title: true, destination: true, startDate: true, endDate: true, timeZone: true })
    .partial(),
  records: z.partialRecord(
    z.enum(recordKinds),
    z.object({ saved: z.array(z.looseObject({ id })), removed: z.array(id) }),
  ),
});
export type TripChange = z.infer<typeof tripChange>;

export function changeOf({ base, next }: Edit): TripChange {
  const details = Object.fromEntries(
    tripDetailKeys.filter((key) => base[key] !== next[key]).map((key) => [key, next[key]]),
  );
  const records: TripChange["records"] = {};
  for (const key of recordKinds) {
    const changed = changedRecords<RecordRow>(base[key], next[key]);
    if (!changed.size) continue;
    const saved = (next[key] as RecordRow[]).filter((row) => changed.has(row.id));
    for (const row of saved) changed.delete(row.id);
    records[key] = { saved: saved.map((row) => ({ ...row })), removed: [...changed] };
  }
  return { details, records };
}

/** The database returns these by ID, and the others in the order they were made. */
export const orderedById = ["activities", "modes", "dayIdeas", "visits", "stays", "nightOverrides"] as const;

/** Records that stayed the same stay the same objects. The caller checks the result, because news comes from outside. */
export function withChange(trip: Trip, { details, records }: TripChange): unknown {
  const lists = recordKinds.flatMap((key) => {
    const change = records[key];
    if (!change) return [];
    const fresh = byId(change.saved);
    const gone = new Set(change.removed);
    const kept: { id: string }[] = trip[key].flatMap((row: RecordRow) => {
      const after = fresh.get(row.id);
      fresh.delete(row.id);
      return after ? [after] : gone.has(row.id) ? [] : [row];
    });
    const list = [...kept, ...fresh.values()];
    return [[key, orderedById.some((name) => name === key) ? sortById(list) : list] as const];
  });
  return { ...trip, ...details, ...Object.fromEntries(lists) };
}
