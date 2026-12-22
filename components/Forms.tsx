"use client";

import { useItineraryNames } from "./ItineraryNames";
import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, CalendarPlus, Clock3, Trash2, X } from "lucide-react";
import {
  addDays,
  formatDate,
  formatTime,
  clockFields,
  localEndpoint,
  fitsSplit,
  pathFor,
  timeOverlaps,
  travelerNames,
  endpointLabel,
  flightLandings,
  zoneAtInstant,
  zoneForClock,
  type TimeRange,
  DEFAULT_VISIT_DURATION,
  emptyTrip,
  makeRange,
  MAX_SUGGESTED_DURATION,
  newId,
  newRow,
  timeMinutes,
  type Category,
  type Item,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { isCalendarDate } from "@/lib/legacy";
import { updateTripDetails } from "@/lib/planning";
import { isTimeZone, timeZoneNames, zoneName } from "@/lib/timeZones";
import { readTicket, TicketFields, ticketInput, TicketSummary } from "./TicketTimes";
import { RequiredLabel } from "./RequiredLabel";
import { WebsiteLink } from "./WebsiteLink";
import { TimeZoneField } from "./TimeZoneField";
import { PanelHeader } from "./ActivityPanel";
import { RemoveDialog } from "./RemoveDialog";
import { ActivityFieldSet, type FieldSource } from "./ActivityFields";
import Options, { OptionReview, optionBooking, type OptionDecision } from "./Options";

export function Dialog({
  title,
  children,
  headerActions,
  onClose,
}: {
  title: string;
  children: ReactNode;
  headerActions?: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdropPressed = useRef(false);
  const heading = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => element.close();
  }, []);

  function outsideDialog(event: {
    target: EventTarget;
    currentTarget: HTMLDialogElement;
    clientX: number;
    clientY: number;
  }) {
    if (event.target !== event.currentTarget) return false;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = outsideDialog(event);
      }}
      onClick={(event) => {
        if (backdropPressed.current && outsideDialog(event)) onClose();
        backdropPressed.current = false;
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <div className="dialog-header-actions">
          {headerActions}
          <button type="button" className="icon" aria-label="Close dialog" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </header>
      {children}
    </dialog>
  );
}

export function DeleteDialogAction({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="icon dialog-delete"
      aria-label={label}
      data-hint={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}

export const categoryNames: Record<Category, string> = {
  activity: "Activity",
  food: "Food & drink",
  hotel: "Stay",
  transport: "Transport",
};

type Placement = "library" | "anytime" | "timed";
type PlanType = "activity" | "block" | "choice";

const placementOptions = [
  { value: "anytime", label: "Anytime", Icon: CalendarDays },
  { value: "timed", label: "Timed", Icon: Clock3 },
] as const;

function timeString(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

function clockTime(time: string | null): string {
  return time ? timeString(timeMinutes(time) % 1440) : "";
}

function splitInterval(time: TimeRange) {
  const start = localEndpoint(time.start);
  const end = localEndpoint(time.end);
  if (start.date !== end.date || start.zone !== end.zone)
    return endpointLabel(time.start) + " – " + endpointLabel(time.end);
  return (
    formatDate(start.date) + " · " + formatTime(start.time) + "–" + formatTime(end.time) + " · " + start.zone
  );
}

function defaultEnd(start: string): string {
  return timeString(Math.min(timeMinutes(start) + DEFAULT_VISIT_DURATION, 2879));
}

export function blankItem(date: string | null, time: string | null, category: Category): Item {
  return {
    id: newId(),
    title: "",
    category,
    date,
    time,
    endTime: time ? defaultEnd(time) : null,
    endDate: category === "hotel" && date ? addDays(date, 1) : null,
    location: "",
    notes: "",
    url: "",
    booked: false,
  };
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function ItemForm({
  initial,
  trip,
  isNew,
  busy,
  renderInterest,
  workingDay,
  panel,
  onSeparate,
  onTransport,
  onStay,
  travelerId,
  dirty,
  onCancel,
  onSave,
  onDelete,
}: {
  initial: Item;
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
  onSave: (item: Item) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const labels = useItineraryNames();
  const [item, setItem] = useState(initial);
  const [type, setType] = useState<PlanType>(
    initial.kind === "block" ? "block" : initial.options ? "choice" : "activity",
  );
  const [placement, setPlacement] = useState<Placement>(
    initial.time || initial.kind === "block" ? "timed" : initial.date ? "anytime" : "library",
  );
  const [start, setStart] = useState(clockTime(initial.time));
  const [savedEnd, setEnd] = useState(
    clockTime(initial.endTime || (initial.time ? defaultEnd(initial.time) : null)),
  );
  const [endEdited, setEndEdited] = useState(false);
  const [late, setLate] = useState(Boolean(initial.time && timeMinutes(initial.time) >= 1440));
  const dayField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const askRemove = () => {
    setError("");
    setConfirmDelete(true);
  };
  const [optionDecision, setOptionDecision] = useState<OptionDecision | null>(null);
  // Switching the booking selector is reversible until the visit is saved.
  const optionDrafts = useRef(new Map<string, NonNullable<Item["optionBookings"]>[number]>());
  const nameField = useRef<HTMLInputElement>(null);
  const regionsId = useId();

  const inPlan = placement !== "library";
  const block = type === "block";
  const choice = type === "choice";
  const savedActivity = !!(
    panel &&
    item.activityId &&
    !choice &&
    !block &&
    (item.category === "activity" || item.category === "food")
  );
  const timed = inPlan && (placement === "timed" || block || choice);
  const ordinaryActivity = item.category === "activity" || item.category === "food";
  const canAddAlternatives = !choice && !isNew && initial.kind === "visit" && ordinaryActivity && timed;
  const booked = timed && (choice ? Boolean(item.bookedActivityId) : item.booked);
  const date = item.date ?? workingDay;
  const [editTicket, setEditTicket] = useState(false);
  function initialTicketFields(clock: string | null, fallback: string) {
    return {
      date,
      time: clockTime(clock) || fallback,
      zone: initial.agendaZone || zoneForClock(trip, date, initial.time || "09:00"),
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
  const enteringTicket = timed && !block && booked && editTicket;
  const localEnd = { ...ticketEnd, zone: ticketStart.zone };
  let ticket: TimeRange | undefined;
  let ticketError = "";
  if (enteringTicket) {
    try {
      ticket = readTicket(ticketStart, localEnd);
    } catch (err) {
      ticketError = message(err, "Check the dates, times and zones.");
    }
  }
  const landings = useMemo(
    () => flightLandings(trip, initial.id, travelerId),
    [trip, initial.id, travelerId],
  );
  const agendaZone = ticket
    ? zoneAtInstant(trip.timeZone, landings, ticket.start.instant)
    : isCalendarDate(date) && start
      ? zoneForClock(trip, date, late ? timeString(timeMinutes(start) + 1440) : start, landings)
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
    !block &&
    !choice &&
    !endEdited &&
    (initial.kind !== "visit" || (isNew && !initial.endTime)) &&
    !initial.pathId &&
    startWithOffset &&
    isCalendarDate(date)
      ? makeRange(date, startWithOffset, null, agendaZone, validDuration ? duration : undefined)
      : null;
  const end = automaticRange ? clockTime(clockFields(automaticRange).endTime) : savedEnd;
  const outings = useMemo(
    () =>
      trip.blocks.map((entry) => ({
        id: entry.id,
        title: entry.title,
        ...clockFields(entry.time),
      })),
    [trip.blocks],
  );
  const visibleBlocks =
    inPlan && !block
      ? outings.filter((entry) => entry.date === itineraryDay || entry.id === item.blockId)
      : [];
  const occurrenceTime = trip.visits.find((v) => v.id === initial.id)?.time;
  const period = occurrenceTime && trip.splits.find((s) => timeOverlaps(s.time, occurrenceTime));
  const selectedPath = period && travelerId && pathFor(period, travelerId);
  const audience = initial.attendeeIds?.length
    ? travelerNames(trip, initial.attendeeIds, undefined, labels)
    : "Everyone";
  const outside = period && occurrenceTime && !fitsSplit(period.time, occurrenceTime);
  const splitError = period && item.pathId && error.includes("split window");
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
  const separate = (mode: "new" | "attendance") => (
    <button
      type="button"
      className="activity-link"
      disabled={dirty || busy}
      onClick={() => onSeparate?.(mode)}
    >
      {mode === "new" ? "Plan separately" : "Customize"}
    </button>
  );

  function change<K extends keyof Item>(key: K, value: Item[K]) {
    setItem((current) => ({ ...current, [key]: value }));
  }

  function changeDay(day: string) {
    setItem((current) => ({
      ...current,
      date: day,
      blockId: day === current.date ? current.blockId : null,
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
    if (next !== "activity") {
      if (automaticRange) setEnd(end);
      setPlacement("timed");
      startTimed();
    }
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

  function chooseOption(id: string | null) {
    if (id && item.options && item.options.length > 1) {
      setOptionDecision({ kind: "choose", chosenId: id });
    } else {
      change("primaryOptionId", id);
    }
  }

  function applyOptionDecision(removeIds: string[], chosenId: string | null, keepNewActivities: boolean) {
    const removed = new Set(removeIds);
    const bookingRemoved = Boolean(item.bookedActivityId && removed.has(item.bookedActivityId));
    const libraryOnly = item.libraryOnlyOptions ?? [];
    const newActivities = keepNewActivities
      ? (item.options ?? []).filter(
          (option) =>
            removed.has(option.id) &&
            option.title.trim() &&
            !trip.activities.some((activity) => activity.id === option.id),
        )
      : [];
    setItem({
      ...item,
      options: item.options?.filter((option) => !removed.has(option.id)),
      primaryOptionId: chosenId && !removed.has(chosenId) ? chosenId : null,
      bookedActivityId: bookingRemoved ? undefined : item.bookedActivityId,
      ticketTime: bookingRemoved ? undefined : item.ticketTime,
      bookingReference: bookingRemoved ? undefined : item.bookingReference,
      optionBookings: item.optionBookings?.filter((booking) => !removed.has(booking.activityId)),
      libraryOnlyOptions: [...libraryOnly, ...newActivities],
    });
    setOptionDecision(null);
  }

  function removeOption(id: string) {
    if (optionBooking(item, id)) {
      setOptionDecision({ kind: "remove", optionId: id });
    } else {
      applyOptionDecision([id], item.primaryOptionId ?? null, false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || optionDecision) return;
    setError("");

    if (timed && !enteringTicket && !start) return setError("Enter a start time for this visit.");
    const title = item.title.trim();
    const region = item.region?.trim() ?? "";
    const url = item.url.trim();
    if (!title) return setError("Enter a name.");
    if (block && !region) return setError("Enter a region for this block.");
    if (!validDuration)
      return setError(`Enter a suggested duration from 1 to ${MAX_SUGGESTED_DURATION} whole minutes.`);
    if (!savedActivity && url && !isWebUrl(url))
      return setError("Enter a website starting with https:// or http://.");
    if (enteringTicket && !ticket) return setError(ticketError);
    if (
      inPlan &&
      (!isCalendarDate(itineraryDay) || itineraryDay < trip.startDate || itineraryDay > trip.endDate)
    ) {
      return setError(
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
      if (!start || !end) return setError("Enter both a start and an end time.");
      const startMinutes = timeMinutes(start);
      const endMinutes = timeMinutes(end);
      const offset = late ? 1440 : 0;
      const finish = offset + endMinutes + (endMinutes < startMinutes ? 1440 : 0);
      if (finish <= startMinutes + offset || finish >= 2880)
        return setError("Choose an end time after the start.");
      time = timeString(startMinutes + offset);
      endTime = timeString(finish);
    }

    const options = choice
      ? (item.options ?? []).map((option) => ({
          ...option,
          title: option.title.trim(),
        }))
      : undefined;
    if (options && !options.length) return setError("Add an option.");
    if (options?.some((option) => !option.title)) return setError("Name each option.");
    const selectedBlock = visibleBlocks.find((entry) => entry.id === item.blockId);

    const kind = block ? "block" : !inPlan ? "activity" : timed ? "visit" : "idea";
    try {
      await onSave({
        ...item,
        title,
        kind,
        route: undefined,
        category: block ? "activity" : choice && item.category === "hotel" ? "activity" : item.category,
        date: inPlan ? itineraryDay : null,
        ticketTime: booked ? (ticket ?? item.ticketTime) : undefined,
        useTicketTime: Boolean(ticket),
        time,
        endTime,
        endDate: null,
        location: item.location.trim(),
        region,
        url,
        booked,
        bookedActivityId: choice && booked ? item.bookedActivityId : undefined,
        bookingReference: booked ? item.bookingReference?.trim() || undefined : undefined,
        blockId: selectedBlock?.id ?? null,
        options,
        libraryOnlyOptions: choice ? item.libraryOnlyOptions : undefined,
        optionBookings: choice ? item.optionBookings : undefined,
        primaryOptionId: choice ? (item.primaryOptionId ?? null) : undefined,
      });
    } catch (failure) {
      setError(message(failure, "Couldn’t save this item. Try again."));
    }
  }

  const deleteLabel = initial.date ? "Remove from itinerary" : "Delete from library";
  const dialogTitle = !isNew
    ? "Edit item"
    : initial.date
      ? "Add to itinerary"
      : initial.category === "hotel"
        ? "Save a hotel"
        : "Save an activity";
  // A draft of the activity itself, edited with the same fields as in the Library.
  const draftActivity: SavedActivity = {
    ...newRow(trip, item.id),
    name: item.title,
    regionId: null,
    categoryIds: [],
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
      tags: item.tags?.join(",") ?? "",
    }),
    change: (_, field, value) =>
      setItem((current) => ({
        ...current,
        ...(field === "duration"
          ? { suggestedDuration: value ? Number(value) : undefined }
          : field === "tags"
            ? { tags: value.split(",") }
            : { [field]: value || (field === "subcategory" ? undefined : "") }),
        ...(field === "category" ? { subcategory: undefined } : {}),
      })),
  };
  const activityFields = !block && !choice && !savedActivity && (
    <ActivityFieldSet trip={trip} activity={draftActivity} edits={draftFields} />
  );

  const editor = (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy} inert={!!panel?.review}>
      <div className="panel-inputs">
        {savedActivity && (
          <div className="visit-identity">
            <h3>{panel?.title || item.title}</h3>
            {panel?.details && (
              <button type="button" className="activity-link" onClick={panel.details}>
                Activity details
              </button>
            )}
            {ordinaryActivity && <WebsiteLink url={item.url} />}
          </div>
        )}
        {!savedActivity && (
          <label>
            <RequiredLabel>Name</RequiredLabel>
            <input
              ref={nameField}
              aria-label="Name"
              autoFocus
              data-autofocus
              required
              value={item.title}
              onChange={(event) => change("title", event.target.value)}
              placeholder={
                choice
                  ? "Group lunch"
                  : block
                    ? "Explore Gion"
                    : item.category === "hotel"
                      ? "Hotel or place to stay"
                      : "Activity name"
              }
            />
          </label>
        )}
        {!choice &&
          !block &&
          ordinaryActivity &&
          item.activityId &&
          trip.activities.some((a) => a.id === item.activityId) &&
          renderInterest(item.activityId)}
        {isNew && inPlan && initial.category === "activity" && !initial.activityId && (
          <label>
            Type
            <select
              value={type}
              onChange={(event) => {
                const next = event.target.value;
                if (next === "transport" && onTransport)
                  return onTransport(
                    date,
                    timed ? startWithOffset || undefined : undefined,
                    Boolean(item.title.trim() || item.notes?.trim()),
                  );
                if (next === "hotel" && onStay) return onStay(date, item.title.trim());
                change("category", "activity");
                change("activityId", undefined);
                change("subcategory", undefined);
                changeType(next as PlanType);
              }}
            >
              <option value="activity">Activity</option>
              {onStay && <option value="hotel">Stay</option>}
              {onTransport && <option value="transport">Transport</option>}
              <option value="block">Outing</option>
              <option value="choice">Options</option>
            </select>
          </label>
        )}
        {choice && (
          <label>
            Category
            <select
              value={item.category === "food" ? "food" : "activity"}
              onChange={(event) => {
                change("category", event.target.value as Category);
                change("subcategory", undefined);
              }}
            >
              <option value="activity">{categoryNames.activity}</option>
              <option value="food">{categoryNames.food}</option>
            </select>
          </label>
        )}
        {block && (
          <label>
            <RequiredLabel>Region</RequiredLabel>
            <input
              required
              list={regionsId}
              value={item.region ?? ""}
              onChange={(event) => change("region", event.target.value)}
            />
            <datalist id={regionsId}>
              {trip.regions.map((region) => (
                <option key={region.id} value={region.name} />
              ))}
            </datalist>
          </label>
        )}
        {inPlan && !block && !choice && !savedActivity && (
          <div className="seg" role="group" aria-label="Placement">
            {placementOptions.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                disabled={value === "anytime" && !!initial.booked}
                aria-pressed={placement === value}
                onClick={() => changePlacement(value)}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        )}
        {timed && !block && (!choice || booked) && (
          <>
            {booked && item.ticketTime && <TicketSummary ticket={item.ticketTime} flight={false} />}
            <label className="check">
              <input
                type="checkbox"
                checked={editTicket}
                onChange={(e) => {
                  setEditTicket(e.target.checked);
                  if (e.target.checked && !choice) change("booked", true);
                  if (e.target.checked && item.ticketTime) {
                    setTicketStart(ticketInput(item.ticketTime.start));
                    setTicketEnd(ticketInput(item.ticketTime.end));
                  } else if (e.target.checked) {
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
                }}
              />
              Use dates and times from booking
            </label>
            {enteringTicket && (
              <>
                <TicketFields
                  label="Booking start"
                  value={ticketStart}
                  onChange={setTicketStart}
                  showZone
                  suggestedZones={[trip.timeZone]}
                />
                <TicketFields label="Booking end" value={localEnd} onChange={setTicketEnd} showZone={false} />
                {itineraryStart && ticket && (
                  <div className="ticket-summary">
                    <strong>On the itinerary</strong>
                    <div>
                      {endpointLabel(itineraryStart)} →{" "}
                      {endpointLabel({
                        ...ticket.end,
                        zone: agendaZone,
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
        {inPlan && !enteringTicket && (
          <label>
            <RequiredLabel>Day</RequiredLabel>
            <input
              type="date"
              ref={dayField}
              autoFocus={savedActivity}
              required
              min={trip.startDate}
              max={trip.endDate}
              value={date}
              onChange={(event) => changeDay(event.target.value)}
            />
          </label>
        )}
        {savedActivity && !enteringTicket && (
          <div className="fields">
            <label>
              {initial.booked || booked ? <RequiredLabel>Start time</RequiredLabel> : "Start time"}
              <input
                type="time"
                aria-label="Start time"
                required={initial.booked || booked}
                value={start}
                onChange={(e) => {
                  if (e.target.value) setPlacement("timed");
                  else if (!initial.booked && !booked) setPlacement("anytime");
                  changeStart(e.target.value);
                }}
              />
            </label>
            <label>
              {timed ? <RequiredLabel>End time</RequiredLabel> : "End time"}
              <input
                type="time"
                required={timed}
                disabled={!timed}
                value={timed ? end : ""}
                onChange={(e) => {
                  setEndEdited(true);
                  setEnd(e.target.value);
                }}
              />
            </label>
          </div>
        )}
        {savedActivity && !enteringTicket && !booked && !initial.booked && (
          <small>No start time = Anytime</small>
        )}
        {timed && !enteringTicket && (
          <>
            {(item.ticketTime || landings.length > 0) && <small>{zoneName(agendaZone)}</small>}
            {!savedActivity && (
              <div className="fields">
                <label>
                  <RequiredLabel>Start time</RequiredLabel>
                  <input
                    type="time"
                    required
                    value={start}
                    onChange={(event) => changeStart(event.target.value)}
                  />
                </label>
                <label>
                  <RequiredLabel>End time</RequiredLabel>
                  <input
                    type="time"
                    required
                    value={end}
                    onChange={(event) => {
                      setEndEdited(true);
                      setEnd(event.target.value);
                    }}
                  />
                </label>
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={late} onChange={(event) => setLate(event.target.checked)} />
              Starts after midnight
            </label>
          </>
        )}
        {onSeparate && timed && ordinaryActivity && !block && !item.blockId && occurrenceTime && (
          <div className="visit-attendance">
            {period && (
              <>
                <strong>Attending · {item.pathId === null ? "Everyone" : audience}</strong>
                {outside && (
                  <small>
                    Crosses the split. Customize attendance for the entire visit or adjust the split.
                  </small>
                )}
                {initial.unusualAttendance && <small>Edits update this visit for all attendees.</small>}
                {separate("attendance")}
                {initial.pathId && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={item.pathId === null}
                      onChange={(e) => change("pathId", e.target.checked ? null : initial.pathId)}
                    />
                    Share with everyone
                  </label>
                )}
              </>
            )}
            {(!period || (selectedPath && selectedPath.travelerIds.length > 1)) && separate("new")}
          </div>
        )}
        {!block && inPlan && (!timed || !item.pathId) && visibleBlocks.length > 0 && (
          <label>
            Outing
            <select
              value={item.blockId ?? ""}
              onChange={(event) => change("blockId", event.target.value || null)}
            >
              <option value="">None</option>
              {visibleBlocks.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {activityFields}
        {choice && (
          <Options
            item={item}
            activities={trip.activities}
            onChange={setItem}
            renderInterest={renderInterest}
            onChoose={chooseOption}
            onRemove={removeOption}
          />
        )}
        {canAddAlternatives && item.activityId && (
          <div>
            <button type="button" className="outline-new" onClick={addAlternatives}>
              Add options
            </button>
          </div>
        )}
        {savedActivity && (
          <label>
            Visit notes
            <textarea
              rows={2}
              placeholder="Only for this visit"
              value={item.notes}
              onChange={(e) => change("notes", e.target.value)}
            />
          </label>
        )}
        {!block && timed && (
          <details>
            <summary>{savedActivity ? "Booking details" : "Notes & booking"}</summary>
            <div className="extra">
              {!savedActivity && (
                <label>
                  Visit notes
                  <textarea value={item.notes} onChange={(event) => change("notes", event.target.value)} />
                </label>
              )}
              {!choice && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.booked}
                    onChange={(event) => change("booked", event.target.checked)}
                  />
                  Booked
                </label>
              )}
              {choice && (
                <label>
                  Booked option
                  <select
                    value={item.bookedActivityId ?? ""}
                    onChange={(event) => {
                      const bookedActivityId = event.target.value || undefined;
                      if (item.bookedActivityId) {
                        optionDrafts.current.set(item.bookedActivityId, {
                          activityId: item.bookedActivityId,
                          reference: item.bookingReference,
                          ticketTime: ticket ?? item.ticketTime,
                        });
                      }
                      const restored = bookedActivityId
                        ? (optionDrafts.current.get(bookedActivityId) ??
                          optionBooking(item, bookedActivityId))
                        : undefined;
                      setEditTicket(false);
                      setItem((current) => ({
                        ...current,
                        bookedActivityId,
                        ticketTime: restored?.ticketTime,
                        bookingReference: restored?.reference,
                        // The selector edits the first booking. Browsing another
                        // booked option must not drop that backup on the way back.
                        optionBookings: current.optionBookings?.filter(
                          (booking) => booking.activityId !== initial.bookedActivityId,
                        ),
                      }));
                    }}
                  >
                    <option value="">None</option>
                    {item.options?.map((option, index) => (
                      <option key={option.id} value={option.id}>
                        {option.title || "Option " + (index + 1)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {booked && (
                <label>
                  Booking reference
                  <input
                    value={item.bookingReference ?? ""}
                    onChange={(event) => change("bookingReference", event.target.value)}
                  />
                </label>
              )}
            </div>
          </details>
        )}
      </div>
      <footer>
        {panel && inPlan && isCalendarDate(itineraryDay) && (
          <div className="panel-summary plan-summary" role="status">
            <strong>
              {isNew ? "Add to " : "Plan for "}
              {formatDate(itineraryDay)}
            </strong>
            {timed && start && end && !enteringTicket ? (
              <div>
                {formatTime(start)}–{formatTime(end)}
                {end < start && " next day"}
                {landings.length > 0 && " · " + zoneName(agendaZone)}
              </div>
            ) : (
              !timed && <div>Anytime</div>
            )}
            {choice && <small>All options share this time.</small>}
            {booked && <small>Your booking won’t change.</small>}
            {initial.booked &&
              (!booked || (choice && item.bookedActivityId !== initial.bookedActivityId)) && (
                <small className="activity-error">
                  Saving removes the original booking
                  {initial.bookingReference ? " · " + initial.bookingReference : ""} from this trip only.
                </small>
              )}
          </div>
        )}
        {splitError && period ? (
          <div className="error" role="alert">
            Keep this visit within the separate plan on {splitInterval(period.time)}.{" "}
            <button type="button" className="activity-link" onClick={restoreVisitTime}>
              Restore original time
            </button>
          </div>
        ) : (
          error && (
            <p role="alert" className="error">
              {error}
            </p>
          )
        )}
        {!inPlan && !isNew && (
          <button
            type="button"
            className="outline-new footer-leading"
            disabled={busy}
            onClick={() => changePlacement("timed")}
          >
            <CalendarPlus size={16} aria-hidden="true" /> Add to itinerary
          </button>
        )}
        {!initial.date && inPlan && !block && !choice && (
          <button type="button" className="outline-new" onClick={() => changePlacement("library")}>
            Back to saved item
          </button>
        )}
        <button
          type="button"
          className="outline-new"
          disabled={busy}
          onClick={onCancel}
          data-hint={dirty ? "Discard unsaved changes" : undefined}
        >
          Cancel
        </button>
        <button className="primary" disabled={busy || Boolean(optionDecision)}>
          {busy
            ? "Saving…"
            : savedActivity && isNew
              ? "Add visit"
              : !initial.date && inPlan
                ? "Add visit"
                : !isNew
                  ? "Save changes"
                  : inPlan
                    ? "Add to itinerary"
                    : item.category === "hotel"
                      ? "Save hotel"
                      : "Save activity"}
        </button>
      </footer>
      {optionDecision && (
        <Dialog
          title={optionDecision.kind === "choose" ? "Review backups" : "Remove option"}
          onClose={() => setOptionDecision(null)}
        >
          <OptionReview
            decision={optionDecision}
            item={item}
            onCancel={() => setOptionDecision(null)}
            onConfirm={(removeIds) =>
              applyOptionDecision(
                removeIds,
                optionDecision.kind === "choose" ? optionDecision.chosenId : (item.primaryOptionId ?? null),
                optionDecision.kind === "choose",
              )
            }
          />
        </Dialog>
      )}
    </form>
  );

  const close = () => {
    if (!busy) onCancel();
  };

  const content = (
    <>
      {editor}
      {confirmDelete && (
        <RemoveDialog
          verb={initial.date ? "Remove" : "Delete"}
          name={initial.title}
          busy={busy}
          close={() => setConfirmDelete(false)}
          remove={onDelete}
        >
          {initial.unusualAttendance && <p>Removes the linked visit for {audience}.</p>}
          {initial.booked && <p>Your booking won’t be canceled.</p>}
        </RemoveDialog>
      )}
    </>
  );
  if (panel)
    return (
      <>
        <PanelHeader
          title={!isNew ? "Edit visit" : savedActivity ? "New visit" : "Add to itinerary"}
          close={panel.close}
          dirty={dirty}
          remove={isNew ? undefined : askRemove}
          disabled={busy}
        />
        {content}
        {panel.review}
      </>
    );
  const headerActions = !isNew && (
    <DeleteDialogAction label={deleteLabel} disabled={busy || Boolean(optionDecision)} onClick={askRemove} />
  );
  return (
    <Dialog title={dialogTitle} onClose={close} headerActions={headerActions}>
      {content}
    </Dialog>
  );
}

export function TripForm({
  initial,
  onSave,
  busy,
  extra,
}: {
  initial?: Trip;
  extra?: ReactNode;
  onSave: (trip: Trip) => Promise<void>;
  busy: boolean;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [start, setStart] = useState(initial?.startDate ?? "");
  const [end, setEnd] = useState(initial?.endDate ?? "");
  const [zone, setZone] = useState(
    () => initial?.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
  );
  const [error, setError] = useState("");
  const tripId = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim() || !destination.trim()) return setError("Add a trip name and destination.");
    if (!isCalendarDate(start) || !isCalendarDate(end) || start > end)
      return setError("Choose a start and end date in order.");
    const timeZone = zone.trim();
    if (!isTimeZone(timeZone)) {
      const listed = timeZoneNames().some((name) => name.toLowerCase() === timeZone.toLowerCase());
      return setError(
        listed
          ? `This browser cannot use ${timeZone}. Choose a different time zone.`
          : "Choose a valid destination time zone.",
      );
    }
    await save(() => {
      const details = {
        title: title.trim(),
        destination: destination.trim(),
        startDate: start,
        endDate: end,
        timeZone,
      };
      if (initial) return updateTripDetails(initial, details);
      tripId.current ??= newId();
      return emptyTrip({ ...details, id: tripId.current });
    });
  }

  async function save(build: () => Trip | Promise<Trip>) {
    setError("");
    try {
      await onSave(await build());
    } catch (failure) {
      setError(message(failure, "Couldn’t save this trip. Try again."));
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy}>
      <label>
        <RequiredLabel>Trip name</RequiredLabel>
        <input
          autoFocus
          data-autofocus
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Summer in Italy"
        />
      </label>
      <label>
        <RequiredLabel>Destination</RequiredLabel>
        <input
          required
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          placeholder="Florence, Italy"
        />
      </label>
      <div className="fields">
        <label>
          <RequiredLabel>Start date</RequiredLabel>
          <input
            type="date"
            required
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
              if (end < event.target.value) setEnd(event.target.value);
            }}
          />
        </label>
        <label>
          <RequiredLabel>End date</RequiredLabel>
          <input
            type="date"
            required
            min={start}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
      </div>
      <TimeZoneField
        label="Destination time zone"
        value={zone}
        onChange={setZone}
        suggestedZones={initial ? [initial.timeZone] : undefined}
      />
      {initial && zone !== initial.timeZone && (
        <p>
          Plans keep their calendar dates and local times. Flights and bookings entered with a time zone keep
          their confirmed instants.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        {extra}
        {process.env.SAMPLE_TRIP && !initial && (
          <button
            type="button"
            className="outline-new footer-leading"
            disabled={busy}
            onClick={() => void save(async () => (await import("@/lib/sampleTrip")).newSampleTrip())}
          >
            Use sample trip
          </button>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : initial ? "Save changes" : "Create trip"}
        </button>
      </footer>
    </form>
  );
}
