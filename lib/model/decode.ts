/** Reading a trip from the database, including trips saved before later additions. */
import { z } from "zod";
import { sharedClock } from "./clock";
import { withoutOutings } from "./outings";
import { pathFor } from "./people";
import { id, range, type Trip, tripSchema } from "./schema";
import { isTrip } from "./validate";

export function decodeTrip(value: unknown): Trip {
  if (value && typeof value === "object" && "schemaVersion" in value && value.schemaVersion === 2) {
    const normalized: unknown = withoutOutings({
      travelers: [],
      splits: [],
      journeys: [],
      nightOverrides: [],
      ...value,
    });
    if (isTrip(normalized)) {
      // Earlier rosters could have unassigned people. Give them the original
      // plan, retaining unstaffed paths for review without inventing guests.
      const trip = structuredClone(normalized);
      // Trips could once have their own categories.
      Reflect.deleteProperty(trip, "categories");
      for (const activity of trip.activities) {
        Reflect.deleteProperty(activity, "categoryIds");
        // Heritage was once a subcategory of its own.
        if (activity.subcategory === "Heritage") activity.subcategory = "Sightseeing";
      }
      for (const split of trip.splits) {
        for (const person of trip.travelers)
          if (!pathFor(split, person.id)) split.paths[0]!.travelerIds.push(person.id);
      }
      return trip;
    }
  }
  throw Error("The saved trip could not be read.");
}

/** A trip as the database saves it. It still requires the lists of custom categories and outings, which trips no longer have. */
export const encodeTrip = (trip: Trip) => ({ ...trip, categories: [], blocks: [] });

const sharedPlan = z.object({ time: range, groups: z.array(z.array(id)).min(2) });

export type SharedPlan = z.infer<typeof sharedPlan>;

const sharedLeg = z.object({
  id,
  counts: z.boolean(),
  pending: z
    .object({ arrivalDate: z.iso.date(), from: z.string(), zone: z.string(), flight: z.boolean() })
    .optional(),
});

// The database projects public fields. Strip names and split labels on the server as well.
export function decodeSharedTrip(value: unknown) {
  const { plans, legs } = z
    .object({ plans: z.array(sharedPlan).default([]), legs: z.array(z.array(sharedLeg)).default([]) })
    .parse(value);
  const trip = decodeTrip({ ...(value as object), travelers: [], splits: [] });
  const read = tripSchema.parse(trip);
  return { trip: read, plans, clock: sharedClock(read, legs) };
}
