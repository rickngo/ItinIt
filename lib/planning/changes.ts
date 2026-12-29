import { z } from "zod";
import { collections, type RecordRow, type Trip } from "../model";
import { id, tripSchema } from "../model/schema";
import { tripDetailKeys } from "./clocks";
import { changedRecords } from "./records";
import type { Edit } from "./ownEdits";

/** What an edit changes, for a server that already has the trip it started from. */
export const tripChange = z.object({
  details: tripSchema
    .pick({ title: true, destination: true, startDate: true, endDate: true, timeZone: true })
    .partial(),
  records: z.partialRecord(
    z.enum(collections),
    z.object({ saved: z.array(z.looseObject({ id })), removed: z.array(id) }),
  ),
});
type TripChange = z.infer<typeof tripChange>;

export function changeOf({ base, next }: Edit): TripChange {
  const details = Object.fromEntries(
    tripDetailKeys.filter((key) => base[key] !== next[key]).map((key) => [key, next[key]]),
  );
  const records: TripChange["records"] = {};
  for (const key of collections) {
    const changed = changedRecords<RecordRow>(base[key], next[key]);
    if (!changed.size) continue;
    const saved = (next[key] as RecordRow[]).filter((row) => changed.has(row.id));
    for (const row of saved) changed.delete(row.id);
    records[key] = { saved: saved.map((row) => ({ ...row })), removed: [...changed] };
  }
  return { details, records };
}

/** The caller checks the result, because the change can come from outside. */
export function withChange(trip: Trip, { details, records }: TripChange): unknown {
  const rows = collections.map((key) => {
    const { saved = [], removed = [] } = records[key] ?? {};
    const changed = new Map(saved.map((row) => [row.id, row]));
    const kept = trip[key].flatMap((row) => {
      const after = changed.get(row.id) ?? row;
      changed.delete(row.id);
      return removed.includes(row.id) ? [] : [after];
    });
    return [key, [...kept, ...changed.values()]] as const;
  });
  return { ...trip, ...details, ...Object.fromEntries(rows) };
}
