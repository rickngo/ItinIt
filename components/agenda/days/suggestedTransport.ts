import { z } from "zod";
import { type TravelerId, legDays, transportFor, type Trip } from "@/lib/model";

export const wayThereOrBack = z.enum(["there", "back"]);
export type WayThereOrBack = z.infer<typeof wayThereOrBack>;

function travelDays(trip: Trip, travelerId?: TravelerId) {
  return transportFor(trip, travelerId)
    .flatMap((transport) => transport.legs)
    .map(legDays)
    .flatMap(({ date, arrivalDate }) => [date, arrivalDate]);
}

export function suggestedTransport(trip: Trip, travelerId?: TravelerId, closed: WayThereOrBack[] = []) {
  const { startDate, endDate } = trip;
  const days = travelDays(trip, travelerId);
  const suggested = new Map<string, WayThereOrBack>();
  if (!closed.includes("there") && !days.some((day) => day <= startDate)) suggested.set(startDate, "there");
  if (endDate > startDate && !closed.includes("back") && !days.some((day) => day >= endDate))
    suggested.set(endDate, "back");
  return suggested;
}
