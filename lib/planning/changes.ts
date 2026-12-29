import { z } from "zod";
import { type Collection, collections, type RecordRow, type Trip } from "../model";
import { id, tripSchema } from "../model/schema";
import { tripDetailKeys } from "./clocks";
import { changedRecords, stable } from "./records";
import type { Edit } from "./ownEdits";

/** What an edit changes, for a database that already has the trip it started from. */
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

const rows = z.array(z.looseObject({ id }));
/** What changed in a trip since a revision: the IDs, and those records that are still there. */
export const tripNews = z.object({
  since: z.int(),
  changed: z.array(id),
  news: z.looseObject({
    id,
    ...(Object.fromEntries(collections.map((key) => [key, rows])) as Record<Collection, typeof rows>),
  }),
});
type TripNews = z.infer<typeof tripNews>;

/** The news that turns one version of a trip into another, also where only a record's revision differs. */
export function newsBetween(base: Trip, next: Trip): Omit<TripNews, "since"> {
  const changed: string[] = [];
  const lists = collections.map((key) => {
    const before = new Map((base[key] as RecordRow[]).map((row) => [row.id, stable(row)]));
    const saved = (next[key] as RecordRow[]).filter((row) => before.get(row.id) !== stable(row));
    const left = new Set(next[key].map((row) => row.id));
    changed.push(...saved.map((row) => row.id), ...[...before.keys()].filter((old) => !left.has(old)));
    return [key, saved.map((row) => ({ ...row })) as z.infer<typeof rows>] as const;
  });
  const fresh = Object.fromEntries(lists) as Record<Collection, z.infer<typeof rows>>;
  return { changed, news: { ...next, ...fresh } };
}

/** The database returns these by ID, and the others in the order they were made. */
export const orderedById = ["activities", "modes", "dayIdeas", "visits", "stays", "nightOverrides"] as const;

/** Records that stayed the same stay the same objects. The caller checks the result, because news comes from outside. */
export function withNews(trip: Trip, { changed, news }: Omit<TripNews, "since">): unknown {
  const ids = new Set(changed);
  const lists = collections.map((key) => {
    const fresh = new Map(news[key].map((row) => [row.id, row]));
    const kept: { id: string }[] = trip[key].flatMap((row: RecordRow) => {
      const after = fresh.get(row.id);
      fresh.delete(row.id);
      return after ? [after] : ids.has(row.id) ? [] : [row];
    });
    const list = [...kept, ...fresh.values()];
    const byId = orderedById.some((name) => name === key);
    return [key, byId ? list.sort((a, b) => a.id.localeCompare(b.id)) : list] as const;
  });
  return { ...news, ...Object.fromEntries(lists) };
}
