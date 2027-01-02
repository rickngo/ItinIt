import { type Trip, validateTrip } from "../model";
import { finishTravelEdit } from "./clocks";
import { followTransport } from "./separateTransport";

export function changingTravel(trip: Trip, change: (next: Trip) => void): Trip {
  const next = structuredClone(trip);
  change(next);
  const followed = followTransport(trip, finishTravelEdit(trip, next));
  validateTrip(followed);
  return followed;
}
