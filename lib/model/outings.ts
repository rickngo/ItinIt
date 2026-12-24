/** Reading trips saved while an outing was a record of its own, before parent activities. */
import { z } from "zod";

const text = z.string();
const outing = z.object({
  id: text,
  tripId: text,
  revision: z.number(),
  title: text,
  regionId: text.nullish(),
  time: z.unknown(),
});
const olderTrip = z.looseObject({
  blocks: z.array(outing).default([]),
  activities: z.array(z.looseObject({ id: text })),
  visits: z.array(z.looseObject({ id: text, regionBlockId: text.nullish() })),
  dayIdeas: z.array(z.looseObject({ placement: z.looseObject({ kind: text, blockId: text.optional() }) })),
});

/**
 * The trip with every outing as a parent activity. The visit keeps the outing's ID, and the activity's ID
 * follows from it, so every device reads the same trip until somebody saves it.
 */
export function withoutOutings(value: object): object {
  const { data } = olderTrip.safeParse(value);
  if (!data) return value;
  const { blocks, ...trip } = data;
  // The database returns records by ID, so that is where it will have these too.
  const inOrder = <T extends { id: string }>(rows: T[]) =>
    blocks.length ? rows.sort((a, b) => a.id.localeCompare(b.id)) : rows;
  return {
    ...trip,
    activities: inOrder([
      ...trip.activities,
      ...blocks.map(({ id, tripId, title, regionId }) => ({
        id: "activity-" + id,
        tripId,
        revision: 1,
        name: title,
        kind: "activity",
        subcategory: "Sightseeing",
        regionId: regionId ?? null,
      })),
    ]),
    visits: inOrder([
      ...trip.visits.map(({ regionBlockId, ...visit }) =>
        regionBlockId ? { ...visit, parentId: regionBlockId } : visit,
      ),
      ...blocks.map(({ id, tripId, revision, time }) => ({
        id,
        tripId,
        revision,
        holds: true,
        plan: { kind: "activity", activityId: "activity-" + id },
        time,
        bookings: [],
      })),
    ]),
    dayIdeas: trip.dayIdeas.map((idea) =>
      idea.placement.kind === "region"
        ? { ...idea, placement: { kind: "parent", parentId: idea.placement.blockId } }
        : idea,
    ),
  };
}
