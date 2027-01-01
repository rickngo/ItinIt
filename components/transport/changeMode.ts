import type { Mode, Place, TimeRange, Trip } from "@/lib/model";
import type { LegDraft } from "./transportDraft";
import { airportZone, unknownAirport } from "./useAirportZones";
import { firstOf } from "@/lib/sure";

export function changeMode(
  l: LegDraft,
  mode: Mode,
  { trip, time }: { trip: Trip; time?: TimeRange },
): LegDraft {
  const flight = l.mode.type === "Flight";
  const air = mode.type === "Flight";
  const zoneAt = (place: string, current: string) =>
    airportZone(place) || (unknownAirport(place) ? "" : current);
  const start = air ? zoneAt(l.from, l.start.zone) : flight ? trip.timeZone : l.start.zone;
  const end = air ? zoneAt(l.to, l.end.zone) : flight ? start : l.end.zone;
  return {
    ...l,
    mode,
    start: { ...l.start, zone: start },
    end: { ...l.end, zone: end },
    ...(air !== flight ? { startChosen: air, endChosen: air } : {}),
    duration:
      mode.type === "Walking" && time
        ? String((Date.parse(time.end.instant) - Date.parse(time.start.instant)) / 60000)
        : l.duration,
  };
}

export function zoneFrom(l: LegDraft, end: "from" | "to", { zones }: Place): LegDraft {
  if (zones.length !== 1) return l;
  const zone = firstOf(zones);
  if (end === "to") return { ...l, end: { ...l.end, zone }, endChosen: true };
  return {
    ...l,
    start: { ...l.start, zone },
    startChosen: true,
    ...(l.endChosen ? {} : { end: { ...l.end, zone } }),
  };
}
