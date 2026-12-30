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
  clockLabel,
  rangeLabel,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { lookName, lookOf } from "../../ui/items";
import { visitBookingLabel } from "./AgendaCard";
import type { Positioned, Span } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";

type Item = Span["item"];

function decisionLabel({ options, primaryOptionId }: Item) {
  const count = options?.length ?? 0;
  if (!count) return "";
  if (!primaryOptionId) return `Undecided · ${count} option${count === 1 ? "" : "s"}`;
  return count > 1 ? `Chosen · ${count - 1} backup${count === 2 ? "" : "s"}` : "Chosen";
}

export function placeLabel(item: Item) {
  if (item.options?.length && !item.primaryOptionId) return "";
  return item.route ? `${item.route.from} → ${item.route.to}` : item.location;
}

function clockChangeLabel({ clock, clockChanges }: AgendaState, id: string) {
  const change = clockChanges.find((c) => c.leg === id && !c.departs);
  const before = change && zoneBefore(clock, change);
  return change && before !== change.zone
    ? `Clock changes from ${zoneName(before!)} to ${zoneName(change.zone)}`
    : "";
}

function legDetails({ item, legSegment, endpoint }: Span, route: string, narrow: boolean) {
  const { arrival, departure } = item;
  if (!legSegment || !departure || !arrival) return;
  const [from, to] = [departure, arrival].map((point) => localEndpoint(point));
  const clocks = { from: formatTime(from!.time), to: formatTime(to!.time) };
  const landing = endpoint === "arrival";
  return {
    route,
    departure: endpointLabel(departure),
    arrival: endpointLabel(arrival),
    start: landing ? "" : clocks.from,
    other: narrow ? "" : landing ? clocks.from + " →" : "→ " + clocks.to,
    end: landing ? clocks.to : "",
    duration: elapsedTime(departure, arrival),
    differentClocks: departure.zone !== arrival.zone || from!.date !== to!.date,
  };
}

export function visitDetails(agenda: AgendaState, span: Positioned<Span>) {
  const { cards, interest, labels, onEdit, overview, selfId, trip } = agenda;
  const { clock, clockChanges } = agenda;
  const { item } = span;
  const landing = span.endpoint === "arrival";
  const shownTime =
    landing && item.arrival ? formatTime(localEndpoint(item.arrival).time) : rangeLabel(span.start, span.end);
  const narrow = !!agenda.settings.phone && !agenda.list && agenda.settings.days !== "1";
  const cardZone = landing ? item.arrival?.zone : item.agendaZone;
  const elsewhere =
    !item.departure &&
    clocksDiffer(
      instantAt(item.date, item.time, item.agendaZone),
      item.agendaZone,
      zoneForClock(clock, item.date, item.time, item.agendaZone),
    );
  const time = elsewhere ? shownTime + " · " + zoneName(item.agendaZone) : shownTime;
  const clockChange = landing ? clockChangeLabel(agenda, item.id) : "";
  const title = itemTitle(item);
  const decision = decisionLabel(item);
  const location = placeLabel(item);
  const mismatch = !!item.mismatchedBookings[0]?.ticketTime;
  const bookingLabel = visitBookingLabel(item);
  const people = item.itineraryOnly
    ? undefined
    : (interest?.get(item.activityId ?? "")?.map((person) => person.name) ?? []);
  const leg = legDetails(span, item.route ? location : title, narrow);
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
    participants: item.unusualAttendance && !overview ? participants : undefined,
    attending: item.unusualAttendance && !overview ? item.attendeeIds.length : undefined,
    leg,
    landing,
    label,
  };
}
export type VisitDetails = ReturnType<typeof visitDetails>;
