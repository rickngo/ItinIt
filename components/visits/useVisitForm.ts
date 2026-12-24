import { useId, useMemo, useState } from "react";
import {
  addDays,
  clockFields,
  fitsSplit,
  isCalendarDate,
  type ItemDraft,
  localEndpoint,
  makeRange,
  SplitWindowError,
  timeMinutes,
  timeOverlaps,
  type TimeRange,
  travelClock,
  type Trip,
  zoneAtInstant,
  zoneForClock,
} from "@/lib/model";
import { defaultEnd, timeString } from "../ui/items";
import { clearMarks, markField } from "../ui/markField";
import { message } from "../ui/message";
import { readTicket, ticketInput, ticketProblem } from "./TicketTimes";
import { useOptionChoices } from "./useOptionChoices";

type Placement = "anytime" | "timed";

/** A clock time as an input shows it, also for visits that start after midnight. */
function clockTime(time: string | null): string {
  return time ? timeString(timeMinutes(time) % 1440) : "";
}

export type VisitFormProps = {
  /** The visit as it is now, or as far as a new one has been filled in. */
  initial: ItemDraft;
  trip: Trip;
  isNew: boolean;
  travelerId?: string;
  /** Holds values from elsewhere that were never saved, such as a time to adjust. */
  unsaved?: boolean;
  onSave: (item: ItemDraft, base: Trip) => Promise<void> | void;
};

/** What one window changes about a visit or idea, and what keeping it does. */
export function useVisitForm(props: VisitFormProps) {
  const { isNew, travelerId, onSave } = props;
  // Whatever arrives meanwhile, the window keeps the plan it opened on.
  const [{ initial, trip }] = useState(props);
  const [item, update] = useState(initial);
  const [dirty, setDirty] = useState(!!props.unsaved);
  const setItem: typeof update = (next) => {
    setDirty(true);
    update(next);
  };
  const choice = !!item.options;
  const [placement, setPlacement] = useState<Placement>(initial.time ? "timed" : "anytime");
  const [start, setStart] = useState(clockTime(initial.time));
  const [savedEnd, setEnd] = useState(
    clockTime(initial.endTime || (initial.time ? defaultEnd(initial.time) : null)),
  );
  const [endEdited, setEndEdited] = useState(false);
  const [late, setLate] = useState(Boolean(initial.time && timeMinutes(initial.time) >= 1440));
  const [error, setError] = useState("");
  const errorId = useId();
  const [outsideSplit, setOutsideSplit] = useState(false);

  const holds = !!item.holds;
  const timed = placement === "timed" || holds || choice;
  const ordinaryActivity = item.category === "activity" || item.category === "food";
  const booked = timed && (choice ? Boolean(item.bookedActivityId) : item.booked);
  const date = item.date ?? trip.startDate;
  const [editTicket, setEditTicket] = useState(false);
  const travel = useMemo(() => travelClock(trip, travelerId), [trip, travelerId]);
  function initialTicketFields(clock: string | null, fallback: string) {
    return {
      date,
      time: clockTime(clock) || fallback,
      zone: initial.agendaZone || zoneForClock(travel, date, initial.time || "09:00"),
    };
  }
  const [ticketStart, setTicketStart] = useState(() =>
    initial.ticketTime ? ticketInput(initial.ticketTime.start) : initialTicketFields(initial.time, "09:00"),
  );
  const [ticketEnd, setTicketEnd] = useState(() =>
    initial.ticketTime
      ? ticketInput(initial.ticketTime.end)
      : initialTicketFields(initial.endTime || (initial.time ? defaultEnd(initial.time) : null), "10:00"),
  );
  const enteringTicket = timed && booked && editTicket;
  const [ticketZoneChosen, setTicketZoneChosen] = useState(!!initial.ticketZoneChosen);
  // Until someone chooses a zone, the booking is in the time of that day like any other plan.
  const localStart =
    !ticketZoneChosen && isCalendarDate(ticketStart.date) && ticketStart.time
      ? { ...ticketStart, zone: zoneForClock(travel, ticketStart.date, ticketStart.time) }
      : ticketStart;
  const localEnd = { ...ticketEnd, zone: localStart.zone };
  function changeTicketStart(next: typeof ticketStart) {
    if (next.zone !== localStart.zone) setTicketZoneChosen(true);
    setTicketStart(next);
  }
  let ticket: TimeRange | undefined;
  let ticketError = "";
  if (enteringTicket) {
    try {
      ticket = readTicket(localStart, localEnd);
    } catch (err) {
      ticketError = message(err, "Check the dates, times and zones.");
    }
  }
  const agendaZone = ticket
    ? zoneAtInstant(travel, ticket.start.instant)
    : isCalendarDate(date) && start
      ? zoneForClock(travel, date, late ? timeString(timeMinutes(start) + 1440) : start)
      : trip.timeZone;
  const itineraryStart = ticket && { ...ticket.start, zone: agendaZone };
  const itineraryDay = itineraryStart ? localEndpoint(itineraryStart).date : date;
  const duration = item.suggestedDuration;
  const startWithOffset = start ? timeString(timeMinutes(start) + (late ? 1440 : 0)) : "";
  const automaticRange =
    timed &&
    ordinaryActivity &&
    !choice &&
    !endEdited &&
    (initial.kind !== "visit" || (isNew && !initial.endTime)) &&
    !initial.pathId &&
    startWithOffset &&
    isCalendarDate(date)
      ? makeRange(date, startWithOffset, null, agendaZone, duration)
      : null;
  const end = automaticRange ? clockTime(clockFields(automaticRange).endTime) : savedEnd;
  const occurrenceTime = trip.visits.find((v) => v.id === initial.id)?.time;
  const period = occurrenceTime && trip.splits.find((s) => timeOverlaps(s.time, occurrenceTime));
  const outside = period && occurrenceTime && !fitsSplit(period.time, occurrenceTime);
  function restoreVisitTime() {
    change("date", initial.date);
    setPlacement("timed");
    setStart(clockTime(initial.time));
    setEnd(clockTime(initial.endTime));
    setLate(Boolean(initial.time && timeMinutes(initial.time) >= 1440));
    setEditTicket(false);
    setError("");
  }
  function change<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    setItem((current) => ({ ...current, [key]: value }));
  }

  const optionChoices = useOptionChoices({ initial, item, setItem, trip, ticket, setEditTicket });
  const { optionDecision } = optionChoices;

  function changeDay(day: string) {
    setItem((current) => ({
      ...current,
      date: day,
      parentId: day === current.date ? current.parentId : undefined,
    }));
  }

  function startTimed() {
    setDirty(true);
    if (!start) {
      setStart("09:00");
      setEnd("10:00");
    }
  }

  function changePlacement(next: Placement) {
    setDirty(true);
    setPlacement(next);
    if (next === "timed") startTimed();
    else setStart("");
  }

  /** A booking and a choice need a time. */
  function needTimes() {
    if (timed && start) return;
    setPlacement("timed");
    startTimed();
  }

  function changeStart(next: string) {
    setDirty(true);
    setStart(next);
    setPlacement(next || initial.booked || booked || holds || choice ? "timed" : "anytime");
    if (initial.time && initial.endTime && next && !endEdited) {
      const duration = timeMinutes(initial.endTime) - timeMinutes(initial.time);
      setEnd(clockTime(timeString(timeMinutes(next) + duration)));
    } else if (next && (!end || (!endEdited && start && end === clockTime(defaultEnd(start))))) {
      setEnd(clockTime(defaultEnd(next)));
    }
  }

  function changeEnd(next: string) {
    setDirty(true);
    setEndEdited(true);
    setEnd(next);
  }

  function changeBooked(next: boolean) {
    change("booked", next);
    if (next) needTimes();
  }

  /** Uses the booking's own dates and zones for this visit, starting from what is known. */
  function toggleTicket(use: boolean) {
    setDirty(true);
    setEditTicket(use);
    if (use && !choice) change("booked", true);
    if (use && item.ticketTime) {
      setTicketStart(ticketInput(item.ticketTime.start));
      setTicketEnd(ticketInput(item.ticketTime.end));
    } else if (use) {
      setTicketStart({
        date,
        time: start || "09:00",
        zone: agendaZone,
      });
      setTicketEnd({
        date: end < start ? addDays(date, 1) : date,
        time: end || "10:00",
        zone: agendaZone,
      });
    }
  }

  /** Keeps the draft, or says in the form what has to be corrected first. */
  async function submit(fields: HTMLFormElement) {
    if (optionDecision) return;
    const fail = (field: string, text: string) => {
      setError(text);
      markField(fields, field, errorId);
    };
    clearMarks(fields, errorId);
    setError("");
    setOutsideSplit(false);

    const title = item.title.trim();
    if (choice && !title) return fail("title", "Enter a name.");
    if (timed && !enteringTicket && !start) return fail("time", "Enter a start time for this visit.");
    if (enteringTicket && !ticket) return fail(ticketProblem(localStart, localEnd), ticketError);
    if (!isCalendarDate(itineraryDay) || itineraryDay < trip.startDate || itineraryDay > trip.endDate) {
      return fail(
        enteringTicket ? "ticketStartDate" : "date",
        enteringTicket
          ? "The converted start falls outside this trip. Check the dates and time zones."
          : "Choose a day within this trip.",
      );
    }

    let time: string | null = null;
    let endTime: string | null = null;
    const sameVisitClocks =
      initial.kind === "visit" && initial.time === startWithOffset && clockTime(initial.endTime) === end;
    if (enteringTicket && ticket) {
      const fields = clockFields({
        start: { ...ticket.start, zone: agendaZone },
        end: ticket.end,
      });
      time = fields.time;
      endTime = fields.endTime;
    } else if (automaticRange) {
      time = startWithOffset;
    } else if (timed && sameVisitClocks) {
      time = initial.time;
      endTime = initial.endTime;
    } else if (timed) {
      if (!start || !end) return fail(start ? "endTime" : "time", "Enter both a start and an end time.");
      const startMinutes = timeMinutes(start);
      const endMinutes = timeMinutes(end);
      const offset = late ? 1440 : 0;
      const finish = offset + endMinutes + (endMinutes < startMinutes ? 1440 : 0);
      if (finish <= startMinutes + offset || finish >= 2880)
        return fail("endTime", "Choose an end time after the start.");
      time = timeString(startMinutes + offset);
      endTime = timeString(finish);
    }

    const options = choice
      ? (item.options ?? []).map((option) => ({
          ...option,
          title: option.title.trim(),
        }))
      : undefined;
    if (options && !options.length) return fail("options", "Add an option.");
    const unnamed = options?.find((option) => !option.title);
    if (unnamed) return fail("option-" + unnamed.id, "Name each option.");
    const draft: ItemDraft = {
      ...item,
      title,
      kind: timed ? "visit" : "idea",
      route: undefined,
      category: choice && item.category === "hotel" ? "activity" : item.category,
      date: itineraryDay,
      parentId: itineraryDay === date ? item.parentId : undefined,
      ticketTime: booked ? (ticket ?? item.ticketTime) : undefined,
      useTicketTime: Boolean(ticket),
      ticketZoneChosen: booked && ticketZoneChosen,
      time,
      endTime,
      endDate: null,
      booked,
      bookedActivityId: choice && booked ? item.bookedActivityId : undefined,
      bookingReference: booked ? item.bookingReference?.trim() || undefined : undefined,
      options,
      libraryOnlyOptions: choice ? item.libraryOnlyOptions : undefined,
      optionBookings: choice ? item.optionBookings : undefined,
      primaryOptionId: choice ? (item.primaryOptionId ?? null) : undefined,
    };
    try {
      await onSave(draft, trip);
    } catch (failure) {
      setError(message(failure, "Couldn’t save this visit. Try again."));
      setOutsideSplit(failure instanceof SplitWindowError);
    }
  }

  return {
    ...optionChoices,
    initial,
    trip,
    dirty,
    agendaZone,
    booked,
    change,
    changeBooked,
    changeDay,
    changeEnd,
    changePlacement,
    changeStart,
    changeTicketStart,
    choice,
    date,
    editTicket,
    end,
    enteringTicket,
    error,
    errorId,
    holds,
    item,
    itineraryStart,
    severalZones: travel.changes.length > 0,
    late,
    localEnd,
    localStart,
    outside,
    outsideSplit,
    period,
    placement,
    restoreVisitTime,
    setItem,
    setLate: (next: boolean) => {
      setDirty(true);
      setLate(next);
    },
    setTicketEnd,
    start,
    submit,
    ticket,
    timed,
    toggleTicket,
  };
}
export type VisitFormState = ReturnType<typeof useVisitForm>;
