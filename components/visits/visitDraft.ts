import {
  type ActivityId,
  type TravelerId,
  addDays,
  calendarDays,
  clockFields,
  isCalendarDate,
  type ItemDraft,
  localEndpoint,
  makeRange,
  timeMinutes,
  type TimeRange,
  travelClock,
  type Trip,
  zoneAtInstant,
  zoneForClock,
} from "@/lib/model";
import { defaultEnd, timeString } from "../ui/items";
import { message } from "../ui/message";
import { type LocalTime, readTicket, ticketInput, ticketProblem } from "./ticket";

type Placement = "anytime" | "timed";

export type VisitStart = {
  initial: ItemDraft;
  trip: Trip;
  isNew: boolean;
  travelerId?: TravelerId;
  unsaved?: boolean;
  option?: ActivityId;
  adding?: boolean;
};

/** What the form was opened with. */
export type VisitBase = {
  initial: ItemDraft;
  trip: Trip;
  isNew: boolean;
  travel: ReturnType<typeof travelClock>;
};

export type VisitDraft = {
  item: ItemDraft;
  dirty: boolean;
  placement: Placement;
  start: string;
  end: string;
  endEdited: boolean;
  late: boolean;
  /** The ticket's own date, time and zone are being entered. */
  ticketOpen: boolean;
  ticketStart: LocalTime;
  ticketEnd: LocalTime;
  ticketZoneChosen: boolean;
};

export type VisitChange =
  | { type: "item"; values: Partial<ItemDraft> }
  | { type: "day"; day: string }
  | { type: "placement"; placement: Placement }
  | { type: "start"; start: string }
  | { type: "end"; end: string }
  | { type: "late"; late: boolean }
  | { type: "booked"; booked: boolean; option?: ActivityId }
  | { type: "ticket"; open: boolean }
  | { type: "ticketStart"; start: LocalTime }
  | { type: "ticketEnd"; end: LocalTime };

type Times = { time: string | null; endTime: string | null };
export type FieldProblem = { field: string; problem: string };

const day = 1440;

function clockTime(time: string | null): string {
  return time ? timeString(timeMinutes(time) % day) : "";
}

const endOf = ({ endTime, time }: ItemDraft) => endTime || (time ? defaultEnd(time) : null);

export const visitBase = ({ initial, trip, isNew, travelerId }: VisitStart): VisitBase => ({
  initial,
  trip,
  isNew,
  travel: travelClock(trip, travelerId),
});

export function openVisit(start: VisitStart): VisitDraft {
  const { adding, initial, option, trip, unsaved } = start;
  const { travel } = visitBase(start);
  const date = initial.date ?? trip.startDate;
  const zone = initial.agendaZone || zoneForClock(travel, date, initial.time || "09:00");
  const ticket = initial.ticketTime;
  return {
    item: adding ? { ...initial, booked: true, bookedActivityId: option } : initial,
    dirty: !!unsaved,
    placement: initial.time || adding ? "timed" : "anytime",
    start: clockTime(initial.time) || (adding ? "09:00" : ""),
    end: clockTime(endOf(initial)) || (adding ? "10:00" : ""),
    endEdited: false,
    late: !!initial.time && timeMinutes(initial.time) >= day,
    ticketOpen: false,
    ticketStart: ticket
      ? ticketInput(ticket.start)
      : { date, time: clockTime(initial.time) || "09:00", zone },
    ticketEnd: ticket ? ticketInput(ticket.end) : { date, time: clockTime(endOf(initial)) || "10:00", zone },
    ticketZoneChosen: !!initial.ticketZoneChosen,
  };
}

function readOpenTicket(start: LocalTime, end: LocalTime): { ticket?: TimeRange; ticketError: string } {
  try {
    return { ticket: readTicket(start, end), ticketError: "" };
  } catch (e) {
    return { ticketError: message(e, "Check the dates, times and zones.") };
  }
}

/** On a date that comes twice, the zones of both, unless the time already says which one is meant. */
function twoDaysOf({ travel, trip }: VisitBase, date: string, time: string, chosen?: string) {
  const [first, again] = calendarDays(travel, trip).filter((day) => day.date === date);
  if (!first?.zone || !again?.zone) return;
  if (!time)
    return { zones: [first.zone, again.zone], chosen: chosen === again.zone ? again.zone : first.zone };
  const zones = [undefined, again.zone].map((zone) => zoneForClock(travel, date, time, zone));
  return zones[0] === zones[1] ? undefined : { zones, chosen: zoneForClock(travel, date, time, chosen) };
}

/** What follows from the fields: whether it has a time, in which zone, and when it ends by itself. */
export function readVisit(base: VisitBase, draft: VisitDraft) {
  const { initial, isNew, travel, trip } = base;
  const { item, late, start, ticketStart } = draft;
  const choice = !!item.options;
  const holds = !!item.holds;
  const timed = draft.placement === "timed" || holds || choice;
  const booked = timed && (choice ? !!item.bookedActivityId : item.booked);
  const date = item.date ?? trip.startDate;
  const enteringTicket = booked && draft.ticketOpen;
  const localStart =
    !draft.ticketZoneChosen && isCalendarDate(ticketStart.date) && ticketStart.time
      ? { ...ticketStart, zone: zoneForClock(travel, ticketStart.date, ticketStart.time) }
      : ticketStart;
  const localEnd = { ...draft.ticketEnd, zone: localStart.zone };
  const { ticket, ticketError } = enteringTicket
    ? readOpenTicket(localStart, localEnd)
    : { ticket: undefined, ticketError: "" };
  const startWithOffset = start ? timeString(timeMinutes(start) + (late ? day : 0)) : "";
  const agendaZone = ticket
    ? zoneAtInstant(travel, ticket.start.instant)
    : isCalendarDate(date) && start
      ? zoneForClock(travel, date, startWithOffset, item.agendaZone)
      : trip.timeZone;
  const itineraryStart = ticket && { ...ticket.start, zone: agendaZone };
  const endsByItself =
    timed &&
    (item.category === "activity" || item.category === "food") &&
    !choice &&
    !draft.endEdited &&
    (initial.kind !== "visit" || (isNew && !initial.endTime)) &&
    !initial.pathId;
  const automaticRange =
    endsByItself && startWithOffset && isCalendarDate(date)
      ? makeRange(date, startWithOffset, null, agendaZone, item.suggestedDuration)
      : null;
  return {
    choice,
    holds,
    timed,
    booked,
    date,
    enteringTicket,
    localStart,
    localEnd,
    ticket,
    ticketError,
    startWithOffset,
    agendaZone,
    twoDays:
      ticket || !isCalendarDate(date)
        ? undefined
        : twoDaysOf(base, date, timed ? startWithOffset : "", item.agendaZone),
    itineraryStart,
    itineraryDay: itineraryStart ? localEndpoint(itineraryStart).date : date,
    automatic: !!automaticRange,
    end: automaticRange ? clockTime(clockFields(automaticRange).endTime) : draft.end,
  };
}
type VisitReading = ReturnType<typeof readVisit>;

const withTimes = (draft: VisitDraft): VisitDraft => ({
  ...draft,
  dirty: true,
  placement: "timed",
  ...(!draft.start && { start: "09:00", end: "10:00" }),
});

function movedEnd({ initial }: VisitBase, draft: VisitDraft, { end }: VisitReading, next: string) {
  if (!next) return draft.end;
  if (initial.time && initial.endTime && !draft.endEdited) {
    const duration = timeMinutes(initial.endTime) - timeMinutes(initial.time);
    return clockTime(timeString(timeMinutes(next) + duration));
  }
  const followed = !draft.endEdited && draft.start && end === clockTime(defaultEnd(draft.start));
  return !end || followed ? clockTime(defaultEnd(next)) : draft.end;
}

function openTicket(draft: VisitDraft, { agendaZone, choice, date, end }: VisitReading): VisitDraft {
  const { item, start } = draft;
  const { ticketTime } = item;
  return {
    ...draft,
    dirty: true,
    ticketOpen: true,
    item: choice ? item : { ...item, booked: true },
    ticketStart: ticketTime
      ? ticketInput(ticketTime.start)
      : { date, time: start || "09:00", zone: agendaZone },
    ticketEnd: ticketTime
      ? ticketInput(ticketTime.end)
      : { date: end < start ? addDays(date, 1) : date, time: end || "10:00", zone: agendaZone },
  };
}

export const changeVisitDraft =
  (base: VisitBase) =>
  (draft: VisitDraft, change: VisitChange): VisitDraft => {
    const { item } = draft;
    const read = readVisit(base, draft);
    const changed = { ...draft, dirty: true };
    switch (change.type) {
      case "item":
        return { ...changed, item: { ...item, ...change.values } };
      case "day": {
        const parentId = change.day === item.date ? item.parentId : undefined;
        return { ...changed, item: { ...item, date: change.day, parentId } };
      }
      case "placement":
        return change.placement === "timed"
          ? withTimes(draft)
          : { ...changed, placement: change.placement, start: "" };
      case "start": {
        const { start } = change;
        const timed = start || base.initial.booked || read.booked || read.holds || read.choice;
        return {
          ...changed,
          start,
          placement: timed ? "timed" : "anytime",
          end: movedEnd(base, draft, read, start),
        };
      }
      case "end":
        return { ...changed, end: change.end, endEdited: true };
      case "late":
        return { ...changed, late: change.late };
      case "booked": {
        const bookedActivityId = change.booked ? change.option : undefined;
        const next = { ...changed, item: { ...item, booked: change.booked, bookedActivityId } };
        return change.booked && !(read.timed && draft.start) ? withTimes(next) : next;
      }
      case "ticket":
        return change.open ? openTicket(draft, read) : { ...changed, ticketOpen: false };
      case "ticketStart": {
        const ticketZoneChosen = draft.ticketZoneChosen || change.start.zone !== read.localStart.zone;
        return { ...changed, ticketStart: change.start, ticketZoneChosen };
      }
      case "ticketEnd":
        return { ...changed, ticketEnd: change.end };
    }
  };

function readTimes(start: string, end: string, late: boolean): Times | FieldProblem {
  if (!start || !end)
    return { field: start ? "endTime" : "time", problem: "Enter both a start and an end time." };
  const from = timeMinutes(start) + (late ? day : 0);
  const until = timeMinutes(end) + (late ? day : 0) + (end < start ? day : 0);
  if (until <= from || until >= 2 * day)
    return { field: "endTime", problem: "Choose an end time after the start." };
  return { time: timeString(from), endTime: timeString(until) };
}

function visitTimes({ initial }: VisitBase, draft: VisitDraft, read: VisitReading): Times | FieldProblem {
  const { agendaZone, end, startWithOffset, ticket } = read;
  if (ticket) {
    const { time, endTime } = clockFields({ start: { ...ticket.start, zone: agendaZone }, end: ticket.end });
    return { time, endTime };
  }
  if (read.automatic) return { time: startWithOffset, endTime: null };
  if (!read.timed) return { time: null, endTime: null };
  const unchanged =
    initial.kind === "visit" && initial.time === startWithOffset && clockTime(initial.endTime) === end;
  return unchanged
    ? { time: initial.time, endTime: initial.endTime }
    : readTimes(draft.start, end, draft.late);
}

/** The visit as the fields describe it, or the first field that needs another answer. */
export function enteredVisit(base: VisitBase, draft: VisitDraft): ItemDraft | FieldProblem {
  const { trip } = base;
  const { item } = draft;
  const read = readVisit(base, draft);
  const { booked, choice, enteringTicket, itineraryDay, ticket, timed } = read;
  if (timed && !enteringTicket && !draft.start)
    return { field: "time", problem: "Enter a start time for this visit." };
  if (enteringTicket && !ticket)
    return { field: ticketProblem(read.localStart, read.localEnd), problem: read.ticketError };
  if (!isCalendarDate(itineraryDay) || itineraryDay < trip.startDate || itineraryDay > trip.endDate)
    return enteringTicket
      ? {
          field: "ticketStartDate",
          problem: "The converted start falls outside this trip. Check the dates and time zones.",
        }
      : { field: "date", problem: "Choose a day within this trip." };
  if (item.kind === "idea" && item.attendeeIds?.length === 0)
    return { field: "attending", problem: "Select at least one traveler." };
  const times = visitTimes(base, draft, read);
  if ("problem" in times) return times;
  return {
    ...item,
    title: item.title.trim(),
    kind: timed ? "visit" : "idea",
    route: undefined,
    category: choice && item.category === "stay" ? "activity" : item.category,
    date: itineraryDay,
    parentId: itineraryDay === read.date ? item.parentId : undefined,
    ...times,
    endDate: null,
    ...bookingOf(draft, booked, ticket),
    bookedActivityId: choice && booked ? item.bookedActivityId : undefined,
    optionBookings: choice ? item.optionBookings : undefined,
    primaryOptionId: choice ? (item.primaryOptionId ?? null) : undefined,
  };
}

const bookingOf = ({ item, ticketZoneChosen }: VisitDraft, booked: boolean, ticket?: TimeRange) => ({
  booked,
  ticketTime: booked ? (ticket ?? item.ticketTime) : undefined,
  useTicketTime: !!ticket,
  ticketZoneChosen: booked && ticketZoneChosen,
  bookingReference: booked ? item.bookingReference?.trim() || undefined : undefined,
});
