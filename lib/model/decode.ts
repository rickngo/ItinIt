import { z } from "zod";
import { sharedClock } from "./clock";
import { id, range, type Trip, tripSchema } from "./schema";
import { validateTrip } from "./validate";

export function decodeTrip(value: unknown): Trip {
  try {
    return validateTrip(value);
  } catch (cause) {
    throw Error("The saved trip could not be read.", { cause });
  }
}

const sharedPlan = z.object({ time: range, groups: z.array(z.array(id)).min(2) });

export type SharedPlan = z.infer<typeof sharedPlan>;

const sharedLeg = z.object({
  id,
  counts: z.boolean(),
  pending: z
    .object({ arrivalDate: z.iso.date(), from: z.string(), zone: z.string(), flight: z.boolean() })
    .optional(),
});

export function decodeSharedTrip(value: unknown) {
  const { plans, legs } = z
    .object({ plans: z.array(sharedPlan), legs: z.array(z.array(sharedLeg)) })
    .parse(value);
  // Never pass on names, even if the database would send them. Rides are in legs, not in journeys.
  const trip = tripSchema.parse({ ...(value as object), travelers: [], splits: [], journeys: [] });
  return { trip, plans, clock: sharedClock(trip, legs) };
}
