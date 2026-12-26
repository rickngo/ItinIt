import { z } from "zod";
import { applyTravelClock, sharedClock, travelClock, zoneForClock } from "./clock";
import { id, range, type Trip, tripSchema } from "./schema";
import { clockFields } from "./time";
import { validateTrip } from "./validate";

export function decodeTrip(value: unknown): Trip {
  try {
    return onItsClock(validateTrip(value));
  } catch (cause) {
    throw Error("The saved trip could not be read.", { cause });
  }
}

/** A trip saved under an older clock rule is read with today's, at the same hours. */
function onItsClock(trip: Trip): Trip {
  const clock = travelClock(trip);
  const rides = new Set(trip.journeys.flatMap((j) => j.legs.map((l) => l.id)));
  const current = [...trip.visits, ...trip.splits].every(({ id, time }) => {
    if (rides.has(id)) return true;
    const { date, time: start } = clockFields(time);
    return time.start.zone === zoneForClock(clock, date, start);
  });
  if (current) return trip;
  try {
    const next = structuredClone(trip);
    applyTravelClock(next);
    return validateTrip(next);
  } catch {
    // An hour that a clock change skips in the other zone. The trip still opens as it was saved.
    return trip;
  }
}

const sharedPlan = z.object({ time: range, groups: z.array(z.array(id)).min(2) });

export type SharedPlan = z.infer<typeof sharedPlan>;

const sharedLeg = z.object({
  id,
  counts: z.boolean(),
  assumed: z.boolean().optional(),
  pending: z
    .object({
      date: z.iso.date().optional(),
      arrivalDate: z.iso.date(),
      from: z.string(),
      zone: z.string(),
      flight: z.boolean(),
    })
    .optional(),
});

export function decodeSharedTrip(value: unknown) {
  const { plans, legs } = z
    .object({ plans: z.array(sharedPlan), legs: z.array(z.array(sharedLeg)) })
    .parse(value);
  const trip = tripSchema.parse({ ...(value as object), travelers: [], splits: [], journeys: [] });
  return { trip, plans, clock: sharedClock(trip, legs) };
}
