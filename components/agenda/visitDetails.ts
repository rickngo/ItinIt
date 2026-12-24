import {
  clocksDiffer,
  elapsedTime,
  endpointLabel,
  formatTime,
  instantAt,
  itemTitle,
  localEndpoint,
  travelerNames,
  zoneBefore,
  zoneForClock,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { lookName, lookOf } from "../ui/items";
import { visitBookingLabel } from "./AgendaCard";
import { clockLabel, type Positioned, rangeLabel, type Span } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** Everything a visit's card says, also as the one label that screen readers get. */
export function visitDetails(agenda: AgendaState, span: Positioned<Span>) {
  const { cards, interest, labels, onEdit, overview, selfId, trip } = agenda;
  const { clock, clockChanges } = agenda;
  const { item } = span;
  const landing = span.endpoint === "arrival";
  const shownTime =
    landing && item.arrival ? formatTime(localEndpoint(item.arrival).time) : rangeLabel(span.start, span.end);
  // Three days on a phone leave room for the start alone. The label still says the whole time.
  const narrow = agenda.settings.phone && !agenda.list && agenda.settings.days !== "1";
  const cardZone = landing ? item.arrival?.zone : item.agendaZone;
  // Someone is elsewhere, so the calendar around this plan shows another time.
  const elsewhere =
    !item.departure &&
    clocksDiffer(
      instantAt(item.date, item.time, item.agendaZone),
      item.agendaZone,
      zoneForClock(clock, item.date, item.time),
    );
  const time = elsewhere ? shownTime + " · " + zoneName(item.agendaZone) : shownTime;
  const change = landing ? clockChanges.find((c) => c.leg === item.id) : undefined;
  const before = change && zoneBefore(clock, change);
  const clockChange =
    change && before !== change.zone
      ? `Clock changes from ${zoneName(before!)} to ${zoneName(change.zone)}`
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
  // Nobody can be interested in a quick item.
  const people = item.itineraryOnly
    ? undefined
    : (interest?.get(item.activityId)?.map((person) => person.name) ?? []);
  const leg =
    span.legSegment && item.departure && item.arrival
      ? {
          route: item.route ? location : title,
          departure: endpointLabel(item.departure),
          arrival: endpointLabel(item.arrival),
          clocks: narrow
            ? formatTime(localEndpoint(item.departure).time)
            : `${formatTime(localEndpoint(item.departure).time)} → ${formatTime(localEndpoint(item.arrival).time)}`,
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
    lookName(lookOf(item)),
    participants,
    time,
    location,
    leg && `Departs ${leg.departure}, arrives ${leg.arrival}, ${leg.duration}`,
    decision,
    bookingLabel,
    span.endpoint,
    clockChanges.length > 0 && !elsewhere && cardZone && zoneName(cardZone),
    clockChange,
    item.conflict && "Time conflict",
    item.unusualAttendance && item.attendeeIds.length && item.attendeeIds.length + " attending",
    item.crossing && "Crosses separate plans",
    cards.style === "Custom" && cards.interest && !!people?.length && "Interested: " + people.join(", "),
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title,
    time: narrow && !landing ? clockLabel(span.start) : time,
    location,
    decision,
    bookingLabel,
    mismatch,
    people,
    // The initials beside separate plans already say who goes.
    participants: overview || item.unusualAttendance ? participants : undefined,
    leg,
    landing,
    label,
  };
}
export type VisitDetails = ReturnType<typeof visitDetails>;
