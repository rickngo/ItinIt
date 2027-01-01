import { z } from "zod";
import { sharedClock } from "./clock";
import { id } from "./ids";
import { range, type Trip, tripSchema } from "./schema";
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
  const trip = tripSchema.parse({ ...(value as object), travelers: [], separatePlans: [] });
  return { trip, plans, clock: sharedClock(trip, legs) };
}
