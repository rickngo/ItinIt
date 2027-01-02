import type { Spot, Trip } from "@/lib/model";
import type { Pin } from "./pins";
import { useSpots } from "./useSpots";

export type Located = { pin: Pin; spot: Spot };

export function usePositions(trip: Trip, pins: Pin[], allowed: boolean) {
  const { spots, ...state } = useSpots(trip, pins, allowed);
  const located: Located[] = [];
  const without: Pin[] = [];
  for (const [i, pin] of pins.entries()) {
    const spot = spots[i];
    if (spot) located.push({ pin, spot });
    else if (spot === null) without.push(pin);
  }
  return { located, without, ...state };
}
