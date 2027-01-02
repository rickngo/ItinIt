import { calendarTime, fixedByBooking, landsEarlier, zoneAtInstant } from "../clock";
import { type CalendarDay, calendarDays, dayAt } from "../days";
import type { ActivityId, TravelerId } from "../ids";
import { attendees, passengers } from "../people";
import type { ActivityItem, Path, TimedVisit, TimeRange, Trip } from "../schema";
import { type TimedLeg, timedLegs } from "../transport";
import { byId } from "../trip";
import { sure } from "../../sure";
import { type AgendaClocks, agendaClocks, type Viewer, zoneOfMost, zoneOn } from "./clocks";
import { libraryItem } from "./library";

export type Ride = { leg: TimedLeg; time: TimeRange };

export type AgendaView = {
  trip: Trip;
  viewer: Viewer;
  clocks: AgendaClocks;
  days: CalendarDay[];
  visits: TimedVisit[];
  rides: Ride[];
  base: (id: ActivityId) => ActivityItem;
  pathOf: (visit: TimedVisit) => Path | undefined;
  going: (plan: TimedVisit | TimedLeg) => TravelerId[];
  fixed: (visit: TimedVisit) => boolean;
  zoneOf: (visit: TimedVisit) => string;
  onDay: (date: string, instant: string) => { day?: string };
};

export function agendaView(trip: Trip, viewer: Viewer): AgendaView {
  const { person } = viewer;
  const clocks = agendaClocks(trip, viewer);
  const activities = byId(trip.activities);
  const paths = byId(trip.separatePlans.flatMap((separatePlans) => separatePlans.paths));
  const pathOf = ({ pathId }: TimedVisit) => (pathId ? paths.get(pathId) : undefined);
  const attendance = new Map<string, TravelerId[]>([
    ...trip.visits.map((visit) => [visit.id, attendees(trip, visit, pathOf(visit))] as const),
    ...timedLegs(trip).map((leg) => [leg.id, passengers(trip, leg)] as const),
  ]);
  const going = ({ id }: TimedVisit | TimedLeg) => sure(attendance.get(id));
  const held = new Set(trip.visits.filter(fixedByBooking));
  const fixed = (visit: TimedVisit) => held.has(visit);
  const days = clocks.viewed.changes.some(landsEarlier) ? calendarDays(clocks.viewed, trip) : [];
  return {
    trip,
    viewer,
    clocks,
    days,
    visits: trip.visits.filter((visit) => !person || !visit.pathId || going(visit).includes(person)),
    rides: timedLegs(trip)
      .filter((leg) => !person || going(leg).includes(person))
      .map((leg) => ({ leg, time: calendarTime(clocks.viewed, leg.time) })),
    base: (id) => libraryItem(sure(activities.get(id))),
    pathOf,
    going,
    fixed,
    zoneOf: (visit) =>
      zoneOfMost(viewer, clocks, going(visit), (id) =>
        fixed(visit)
          ? zoneAtInstant(clocks.of(id), visit.time.start.instant)
          : zoneOn(clocks.of(id), visit.time),
      ),
    onDay: (date, instant) => {
      const { day } = dayAt(days, date, instant);
      return day === date ? {} : { day };
    },
  };
}
