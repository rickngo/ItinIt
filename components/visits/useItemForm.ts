import { type FormEvent, type ReactNode, useId, useMemo, useRef, useState } from "react";
import {
  addDays,
  clockFields,
  fitsSplit,
  isCalendarDate,
  type ItemDraft,
  localEndpoint,
  makeRange,
  MAX_SUGGESTED_DURATION,
  newRow,
  pathFor,
  type SavedActivity,
  SplitWindowError,
  timeMinutes,
  timeOverlaps,
  type TimeRange,
  travelClock,
  travelerNames,
  type Trip,
  zoneAtInstant,
  zoneForClock,
} from "@/lib/model";
import { canUnplan } from "@/lib/planning";
import type { FieldSource } from "../library/ActivityFields";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { defaultEnd, timeString } from "../ui/items";
import { clearMarks, markField } from "../ui/markField";
import { message } from "../ui/message";
import { readTicket, ticketInput, ticketProblem } from "./TicketTimes";
import { useParents } from "./useParents";
import { useOptionChoices } from "./useOptionChoices";

type Placement = "library" | "anytime" | "timed";
export type PlanType = "activity" | "choice";

/** A clock time as an input shows it, also for visits that start after midnight. */
function clockTime(time: string | null): string {
  return time ? timeString(timeMinutes(time) % 1440) : "";
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export type ItemFormProps = {
  initial: ItemDraft;
  workingDay: string;
  onTransport?: (day: string, time: string | undefined, started: boolean) => void;
  onStay?: (day: string, name: string) => void;
  onSeparate?: (mode: "new" | "attendance") => void;
  travelerId?: string;
  dirty?: boolean;
  panel?: { close: () => void; details?: () => void; title?: string; review?: ReactNode };
  onCancel: () => void;
  trip: Trip;
  isNew: boolean;
  busy: boolean;
  renderInterest: (id: string, name?: string) => ReactNode;
  onSave: (item: ItemDraft) => Promise<void>;
  onDelete: () => Promise<void>;
};

/** The draft of one visit, idea or saved activity, and what saving it does. */
export function useItemForm(props: ItemFormProps) {
  const { initial, trip, isNew, busy, workingDay, panel, travelerId, onSave } = props;
  const labels = useItineraryNames();
  const [item, setItem] = useState(initial);
  const [type, setType] = useState<PlanType>(initial.options ? "choice" : "activity");
  const [placement, setPlacement] = useState<Placement>(
    initial.time ? "timed" : initial.date ? "anytime" : "library",
  );
  const [start, setStart] = useState(clockTime(initial.time));
  const [savedEnd, setEnd] = useState(
    clockTime(initial.endTime || (initial.time ? defaultEnd(initial.time) : null)),
  );
  const [endEdited, setEndEdited] = useState(false);
  const [late, setLate] = useState(Boolean(initial.time && timeMinutes(initial.time) >= 1440));
  const dayField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const errorId = useId();
  const [outsideSplit, setOutsideSplit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const askRemove = () => {
    setError("");
    setConfirmDelete(true);
  };
  const nameField = useRef<HTMLInputElement>(null);

  const inPlan = placement !== "library";
  const choice = type === "choice";
  const holds = !!item.holds;
  const savedActivity = !!(
    panel &&
    item.activityId &&
    !choice &&
    (item.category === "activity" || item.category === "food")
  );
  const timed = inPlan && (placement === "timed" || holds || choice);
  const ordinaryActivity = item.category === "activity" || item.category === "food";
  const canAddAlternatives = !choice && !isNew && initial.kind === "visit" && ordinaryActivity && timed;
  const booked = timed && (choice ? Boolean(item.bookedActivityId) : item.booked);
  const date = item.date ?? workingDay;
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
  const validDuration =
    duration === undefined ||
    (Number.isInteger(duration) && duration >= 1 && duration <= MAX_SUGGESTED_DURATION);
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
      ? makeRange(date, startWithOffset, null, agendaZone, validDuration ? duration : undefined)
      : null;
  const end = automaticRange ? clockTime(clockFields(automaticRange).endTime) : savedEnd;
  const { parents, inside } = useParents(trip, initial.id);
  const dayParents = inPlan
    ? parents.filter((entry) => entry.date === itineraryDay || entry.id === item.parentId)
    : [];
  const [askInside, setAskInside] = useState<ItemDraft | null>(null);
  const occurrenceTime = trip.visits.find((v) => v.id === initial.id)?.time;
  const period = occurrenceTime && trip.splits.find((s) => timeOverlaps(s.time, occurrenceTime));
  const selectedPath = period && travelerId && pathFor(period, travelerId);
  const audience = initial.attendeeIds?.length
    ? travelerNames(trip, initial.attendeeIds, undefined, labels)
    : "Everyone";
  const outside = period && occurrenceTime && !fitsSplit(period.time, occurrenceTime);
  function restoreVisitTime() {
    change("date", initial.date);
    setPlacement("timed");
    setStart(clockTime(initial.time));
    setEnd(clockTime(initial.endTime));
    setLate(Boolean(initial.time && timeMinutes(initial.time) >= 1440));
    setEditTicket(false);
    setError("");
    requestAnimationFrame(() => dayField.current?.focus());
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
    if (!start) {
      setStart("09:00");
      setEnd("10:00");
    }
  }

  function changePlacement(next: Placement) {
    setPlacement(next);
    if (next === "timed") startTimed();
  }

  function changeType(next: PlanType) {
    setType(next);
    if (next !== "activity") needTimes();
  }

  function needTimes() {
    if (automaticRange) setEnd(end);
    setPlacement("timed");
    startTimed();
  }

  function changeHolds(next: boolean) {
    change("holds", next || undefined);
    if (next) needTimes();
  }

  function changeStart(next: string) {
    setStart(next);
    if (savedActivity && initial.time && initial.endTime && next && !endEdited) {
      const duration = timeMinutes(initial.endTime) - timeMinutes(initial.time);
      setEnd(clockTime(timeString(timeMinutes(next) + duration)));
    } else if (next && (!end || (!endEdited && start && end === clockTime(defaultEnd(start))))) {
      setEnd(clockTime(defaultEnd(next)));
    }
  }

  function addAlternatives() {
    const activityId = item.activityId;
    const activity = trip.activities.find((entry) => entry.id === activityId);
    if (!activity) return;
    setItem({
      ...item,
      options: [{ id: activity.id, title: activity.name }],
      primaryOptionId: null,
      bookedActivityId: item.booked ? activity.id : undefined,
    });
    changeType("choice");
    nameField.current?.focus();
  }

  /** Uses the booking's own dates and zones for this visit, starting from what is known. */
  function toggleTicket(use: boolean) {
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || optionDecision) return;
    const fields = event.currentTarget;
    const fail = (field: string, text: string) => {
      setError(text);
      markField(fields, field, errorId);
    };
    clearMarks(fields, errorId);
    setError("");
    setOutsideSplit(false);

    if (timed && !enteringTicket && !start) return fail("time", "Enter a start time for this visit.");
    const title = item.title.trim();
    const region = item.region?.trim() ?? "";
    const url = item.url.trim();
    if (!title) return fail("title", "Enter a name.");
    if (!validDuration)
      return fail("duration", `Enter a usual duration from 1 to ${MAX_SUGGESTED_DURATION} whole minutes.`);
    if (!savedActivity && url && !isWebUrl(url))
      return fail("url", "Enter a website starting with https:// or http://.");
    if (enteringTicket && !ticket) return fail(ticketProblem(localStart, localEnd), ticketError);
    if (
      inPlan &&
      (!isCalendarDate(itineraryDay) || itineraryDay < trip.startDate || itineraryDay > trip.endDate)
    ) {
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
    const parentId = holds ? undefined : dayParents.find((entry) => entry.id === item.parentId)?.id;
    const kind = !inPlan ? "activity" : timed ? "visit" : "idea";
    const draft: ItemDraft = {
      ...item,
      title,
      kind,
      route: undefined,
      category: choice && item.category === "hotel" ? "activity" : item.category,
      date: inPlan ? itineraryDay : null,
      ticketTime: booked ? (ticket ?? item.ticketTime) : undefined,
      useTicketTime: Boolean(ticket),
      ticketZoneChosen: booked && ticketZoneChosen,
      time,
      endTime,
      endDate: null,
      location: item.location.trim(),
      region,
      url,
      booked,
      bookedActivityId: choice && booked ? item.bookedActivityId : undefined,
      bookingReference: booked ? item.bookingReference?.trim() || undefined : undefined,
      parentId,
      options,
      libraryOnlyOptions: choice ? item.libraryOnlyOptions : undefined,
      optionBookings: choice ? item.optionBookings : undefined,
      primaryOptionId: choice ? (item.primaryOptionId ?? null) : undefined,
    };
    if (initial.holds && !holds && inside.some(canUnplan)) return setAskInside(draft);
    await save(draft);
  }

  async function save(draft: ItemDraft) {
    setAskInside(null);
    try {
      await onSave(draft);
    } catch (failure) {
      setError(message(failure, "Couldn’t save this item. Try again."));
      setOutsideSplit(failure instanceof SplitWindowError);
    }
  }

  // A draft of the activity itself, edited with the same fields as in the Library.
  const draftActivity: SavedActivity = {
    ...newRow(trip, item.id),
    name: item.title,
    regionId: null,
    kind: item.category === "hotel" || item.category === "food" ? item.category : "activity",
  };
  const draftFields: FieldSource = {
    draft: () => undefined,
    values: () => ({
      title: item.title,
      region: item.region ?? "",
      subRegion: item.subRegion ?? "",
      category: item.category,
      subcategory: item.subcategory ?? "",
      duration: item.suggestedDuration?.toString() ?? "",
      location: item.location,
      url: item.url,
      policyIn: item.policyIn ?? "",
      policyOut: item.policyOut ?? "",
      activityNotes: item.activityNotes ?? "",
    }),
    change: (_, field, value) =>
      setItem((current) => ({
        ...current,
        ...(field === "duration"
          ? { suggestedDuration: value ? Number(value) : undefined }
          : { [field]: value || (field === "subcategory" ? undefined : "") }),
        ...(field === "category" ? { subcategory: undefined } : {}),
      })),
  };

  return {
    ...props,
    ...optionChoices,
    addAlternatives,
    agendaZone,
    askRemove,
    askInside,
    audience,
    booked,
    canAddAlternatives,
    change,
    changeDay,
    changeHolds,
    changePlacement,
    changeStart,
    changeType,
    choice,
    confirmDelete,
    date,
    dayField,
    dayParents,
    draftActivity,
    draftFields,
    editTicket,
    end,
    enteringTicket,
    error,
    errorId,
    holds,
    inPlan,
    inside,
    item,
    itineraryDay,
    itineraryStart,
    severalZones: travel.changes.length > 0,
    late,
    localEnd,
    localStart,
    nameField,
    occurrenceTime,
    ordinaryActivity,
    outside,
    outsideSplit,
    period,
    placement,
    restoreVisitTime,
    save,
    savedActivity,
    selectedPath,
    setAskInside,
    setConfirmDelete,
    setEnd,
    setEndEdited,
    setError,
    setItem,
    setLate,
    setPlacement,
    setTicketEnd,
    changeTicketStart,
    start,
    startWithOffset,
    submit,
    ticket,
    timed,
    toggleTicket,
    type,
  };
}
export type ItemFormState = ReturnType<typeof useItemForm>;
