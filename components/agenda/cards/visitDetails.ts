import {
  type ItemId,
  clocksDiffer,
  elapsedTime,
  endpointLabel,
  formatTime,
  instantAt,
  itemTitle,
  localEndpoint,
  routeLabel,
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

function decisionLabel(item: Item) {
  if (item.kind === "leg") return "";
  const { options, primaryOptionId } = item;
  const count = options?.length ?? 0;
  if (!count) return "";
  if (!primaryOptionId) return `Undecided · ${count} option${count === 1 ? "" : "s"}`;
  return count > 1 ? `Chosen · ${count - 1} backup${count === 2 ? "" : "s"}` : "Chosen";
}

export function placeLabel(item: Item) {
  if (item.kind === "leg") return routeLabel(item.route);
  return item.options?.length && !item.primaryOptionId ? "" : item.location;
}

function clockChangeLabel({ clock, clockChanges }: AgendaState, id: ItemId) {
  const change = clockChanges.find((c) => c.leg === id && !c.departs);
  const before = change && zoneBefore(clock, change);
  return before && before !== change.zone
    ? `Clock changes from ${zoneName(before)} to ${zoneName(change.zone)}`
    : "";
}

function legDetails({ item, legSegment, endpoint }: Span, narrow: boolean) {
  if (!legSegment || item.kind !== "leg") return;
  const { arrival, departure } = item;
  const from = localEndpoint(departure);
  const to = localEndpoint(arrival);
  const clocks = { from: formatTime(from.time), to: formatTime(to.time) };
  const landing = endpoint === "arrival";
  return {
    route: routeLabel(item.route),
    departure: endpointLabel(departure),
    arrival: endpointLabel(arrival),
    start: landing ? "" : clocks.from,
    other: narrow ? "" : landing ? clocks.from + " →" : "→ " + clocks.to,
    end: landing ? clocks.to : "",
    duration: elapsedTime(departure, arrival),
    differentClocks: departure.zone !== arrival.zone || from.date !== to.date,
  };
}

const landingOf = ({ item, endpoint }: Span) =>
  endpoint === "arrival" && item.kind === "leg" ? item.arrival : undefined;

/** The hours on a card, with the zone when the calendar runs on another one there. */
function cardClock({ clock, clockChanges }: AgendaState, span: Positioned<Span>) {
  const { item } = span;
  const landing = landingOf(span);
  const shownTime = landing ? formatTime(localEndpoint(landing).time) : rangeLabel(span.start, span.end);
  const cardZone = (landing ?? { zone: item.agendaZone }).zone;
  const elsewhere =
    item.kind === "visit" &&
    clocksDiffer(
      instantAt(item.date, item.time, item.agendaZone),
      item.agendaZone,
      zoneForClock(clock, item.date, item.time, item.agendaZone),
    );
  return {
    time: elsewhere ? shownTime + " · " + zoneName(item.agendaZone) : shownTime,
    zone: clockChanges.length > 0 && !elsewhere && zoneName(cardZone),
  };
}

export function visitDetails(agenda: AgendaState, span: Positioned<Span>) {
  const { cards, interest, labels, onEdit, overview, selfId, trip } = agenda;
  const { item } = span;
  const visit = item.kind === "visit" ? item : undefined;
  const landing = landingOf(span);
  const narrow = !!agenda.settings.phone && !agenda.list && agenda.settings.days !== "1";
  const { time, zone } = cardClock(agenda, span);
  const clockChange = landing ? clockChangeLabel(agenda, item.id) : "";
  const title = itemTitle(item);
  const decision = decisionLabel(item);
  const location = placeLabel(item);
  const mismatch = !!item.mismatchedBookings[0]?.ticketTime;
  const bookingLabel = visitBookingLabel(item);
  const people = visit?.itineraryOnly
    ? undefined
    : (interest?.get(visit?.activityId ?? "")?.map((person) => person.name) ?? []);
  const leg = legDetails(span, narrow);
  const participants =
    (visit?.pathId || item.unusualAttendance) && item.attendeeIds.length && onEdit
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
    zone,
    clockChange,
    item.conflict && "Time conflict",
    item.unusualAttendance && item.attendeeIds.length && item.attendeeIds.length + " attending",
    visit?.crossing && "Crosses separate plans",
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
    landing: !!landing,
    label,
  };
}
export type VisitDetails = ReturnType<typeof visitDetails>;
