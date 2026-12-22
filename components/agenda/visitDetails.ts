import {
  elapsedTime,
  endpointLabel,
  formatTime,
  itemTitle,
  localEndpoint,
  travelerNames,
  type VisitItem,
  zoneAtInstant,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { categoryNames } from "../ui/items";
import { visitBookingLabel } from "./AgendaCard";
import { type Positioned, rangeLabel, type Span } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** Everything a visit's card says, also as the one label that screen readers get. */
export function visitDetails(agenda: AgendaState, span: Positioned<Span<VisitItem>>, end: number) {
  const { cards, interest, labels, landings, onEdit, selfId, trip } = agenda;
  const { item } = span;
  const landing = span.endpoint === "arrival";
  const time =
    landing && item.arrival ? formatTime(localEndpoint(item.arrival).time) : rangeLabel(span.start, end);
  const cardZone = landing ? item.arrival?.zone : item.agendaZone;
  const beforeLanding =
    landing && item.landing
      ? zoneAtInstant(trip.timeZone, landings, new Date(Date.parse(item.landing.instant) - 1).toISOString())
      : undefined;
  const clockChange =
    beforeLanding && beforeLanding !== cardZone
      ? `Clock changes from ${zoneName(beforeLanding)} to ${zoneName(cardZone!)}`
      : "";
  const title = itemTitle(item);
  const count = item.options?.length ?? 0;
  const decision = count
    ? item.primaryOptionId
      ? count > 1
        ? `Chosen · ${count - 1} backup${count === 2 ? "" : "s"}`
        : "Chosen"
      : `Undecided · ${count} option${count === 1 ? "" : "s"}`
    : "";
  const location =
    count && !item.primaryOptionId
      ? ""
      : item.route
        ? `${item.route.from} → ${item.route.to}`
        : item.location;
  const mismatch = !!item.mismatchedBookings[0]?.ticketTime;
  const bookingLabel = visitBookingLabel(item);
  const people = interest?.get(item.activityId)?.map((person) => person.name) ?? [];
  const leg =
    span.legSegment && item.departure && item.arrival
      ? {
          route: item.route ? location : title,
          departure: endpointLabel(item.departure),
          arrival: endpointLabel(item.arrival),
          clocks: `${formatTime(localEndpoint(item.departure).time)} → ${formatTime(localEndpoint(item.arrival).time)}`,
          duration: elapsedTime(item.departure, item.arrival),
          differentClocks:
            item.departure.zone !== item.arrival.zone ||
            localEndpoint(item.departure).date !== localEndpoint(item.arrival).date,
        }
      : undefined;
  const participants =
    (item.pathId || item.unusualAttendance) && item.attendeeIds.length && onEdit
      ? travelerNames(trip, item.attendeeIds, selfId, labels)
      : undefined;
  const label = [
    title,
    categoryNames[item.category],
    participants,
    time,
    location,
    leg && `Departs ${leg.departure}, arrives ${leg.arrival}, ${leg.duration}`,
    decision,
    bookingLabel,
    span.endpoint,
    landings.length > 0 && cardZone && zoneName(cardZone),
    clockChange,
    item.conflict && "Time conflict",
    item.unusualAttendance && item.attendeeIds.length && item.attendeeIds.length + " attending",
    item.crossing && "Crosses separate plans",
    cards.style === "Custom" && cards.interest && people.length > 0 && "Interested: " + people.join(", "),
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title,
    time,
    location,
    decision,
    bookingLabel,
    mismatch,
    people,
    participants,
    leg,
    landing,
    label,
  };
}
export type VisitDetails = ReturnType<typeof visitDetails>;
