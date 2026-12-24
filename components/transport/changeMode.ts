import type { Place, Route, SavedActivity, TimeRange, Trip } from "@/lib/model";
import type { LegDraft } from "./journeyDraft";
import { airportZone, unknownAirport } from "./useAirportZones";

/** Another way of traveling. A flight goes by its airports, which bring their own time zones. */
export function changeMode(
  l: LegDraft,
  mode: SavedActivity,
  { trip, time, home }: { trip: Trip; time?: TimeRange; home?: Route },
): LegDraft {
  const flight = l.mode.subcategory === "Flight";
  const air = mode.subcategory === "Flight";
  const zoneAt = (place: string, current: string) =>
    airportZone(place) || (unknownAirport(place) ? "" : current);
  const suggested = !!home && flight && l.from === home.from && l.to === home.to;
  const { from, to } = home && air && !l.from && !l.to ? home : suggested && !air ? { from: "", to: "" } : l;
  const start = air ? zoneAt(from, l.start.zone) : flight ? trip.timeZone : l.start.zone;
  const end = air ? zoneAt(to, l.end.zone) : flight ? start : l.end.zone;
  return {
    ...l,
    mode,
    from,
    to,
    start: { ...l.start, zone: start },
    end: { ...l.end, zone: end },
    ...(air !== flight ? { startChosen: air, endChosen: air } : {}),
    duration:
      mode.subcategory === "Walking" && time
        ? String((Date.parse(time.end.instant) - Date.parse(time.start.instant)) / 60000)
        : l.duration,
  };
}

/** The time zone of a place that was picked. Without one of its own, the arrival is where it left from. */
export function zoneFrom(l: LegDraft, end: "from" | "to", { zones }: Place): LegDraft {
  if (zones.length !== 1) return l;
  const zone = zones[0]!;
  if (end === "to") return { ...l, end: { ...l.end, zone }, endChosen: true };
  return {
    ...l,
    start: { ...l.start, zone },
    startChosen: true,
    ...(l.endChosen ? {} : { end: { ...l.end, zone } }),
  };
}
