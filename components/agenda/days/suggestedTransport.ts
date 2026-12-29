import { z } from "zod";
import { transportFor, localEndpoint, transportLeg, type Trip } from "@/lib/model";

export const wayThereOrBack = z.enum(["there", "back"]);
export type WayThereOrBack = z.infer<typeof wayThereOrBack>;

function travelDays(trip: Trip, travelerId?: string) {
  return transportFor(trip, travelerId)
    .flatMap((transport) => transport.legs)
    .flatMap((leg) => {
      const { arrival, date } = transportLeg(trip, leg);
      return [date, leg.pending?.arrivalDate ?? localEndpoint(arrival!).date];
    });
}

export function suggestedTransport(trip: Trip, travelerId?: string, closed: WayThereOrBack[] = []) {
  const { startDate, endDate } = trip;
  const days = travelDays(trip, travelerId);
  const suggested = new Map<string, WayThereOrBack>();
  if (!closed.includes("there") && !days.some((day) => day <= startDate)) suggested.set(startDate, "there");
  if (endDate > startDate && !closed.includes("back") && !days.some((day) => day >= endDate))
    suggested.set(endDate, "back");
  return suggested;
}
