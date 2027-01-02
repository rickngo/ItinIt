import { type Trip, validateTrip } from "../model";

export function changing(trip: Trip, change: (next: Trip) => void): Trip {
  const next = structuredClone(trip);
  change(next);
  validateTrip(next);
  return next;
}
