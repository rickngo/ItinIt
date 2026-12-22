import { useEffect, useRef, useState } from "react";
import { type Dates, defaultGuests, nightInfo, sameDates } from "@/lib/accommodation";
import {
  addDays,
  formatDate,
  type HotelStay,
  newRow,
  type NightOverride,
  type SavedActivity,
  stayOptions,
  type Trip,
  tripDays,
} from "@/lib/model";
import { changeNight, saveStay } from "@/lib/planning";
import { message } from "../ui/message";
import type { VisitEditor } from "../planner/useVisitPanels";
import { candidate, type Candidate, money } from "./StayOptions";

function missingAfterEdit(trip: Trip, before: HotelStay, after: HotelStay) {
  const people = trip.travelers.length ? trip.travelers : [{ id: "", name: "" }];
  const groups = new Map<string, string[]>();
  for (const person of people) {
    if (before.travelerIds && !before.travelerIds.includes(person.id)) continue;
    const missing = tripDays({ startDate: before.checkIn, endDate: addDays(before.checkOut, -1) }).filter(
      (day) => {
        if (day === trip.endDate) return false;
        const covered = [...trip.stays.filter((s) => s.id !== before.id), after].some(
          (s) =>
            (!s.travelerIds || s.travelerIds.includes(person.id)) && s.checkIn <= day && s.checkOut > day,
        );
        return !covered && nightInfo(trip, day, person.id).status === "Needs accommodation";
      },
    );
    if (!missing.length) continue;
    const key = missing.join(",");
    const names = groups.get(key) ?? [];
    names.push(person.name);
    groups.set(key, names);
  }
  return Array.from(groups, ([key, names]) => {
    const days = key.split(",");
    const who = names.length === people.length && people.length > 1 ? "Everyone" : names.join(", ");
    const dates =
      days.length > 2 && addDays(days[0]!, days.length - 1) === days.at(-1)
        ? formatDate(days[0]!) + " – " + formatDate(days.at(-1)!)
        : days.map((day) => formatDate(day)).join(", ");
    return who ? who + " · " + dates : dates;
  });
}

export type StayFormProps = {
  editor: VisitEditor;
  visible: boolean;
  comparison: HTMLElement | null;
  busy: boolean;
  cancel: () => void;
  close: () => void;
  dirty: () => void;
  save: (next: Trip, day: string) => Promise<void>;
  schedule: (day: string, time: string, kind: "check-in" | "check-out", hotel: string) => void;
};

/** The draft of one stay, or of one night without a stay, and what saving it does. */
export function useStayForm(props: StayFormProps) {
  const { editor, visible, dirty, save } = props;
  const { base: trip, initial, travelerId } = editor;
  const original = trip.stays.find((s) => s.id === initial.id);
  const hotels = trip.activities
    .filter((a) => a.kind === "hotel")
    .sort((a, b) => a.name.localeCompare(b.name));
  const blank = (): SavedActivity => ({
    ...newRow(trip),
    name: initial.activityId ? "" : initial.title,
    kind: "hotel",
    regionId: null,
    categoryIds: [],
  });
  const [options, setOptions] = useState<Candidate[]>(() =>
    original
      ? stayOptions(original).map((o) =>
          candidate(
            hotels.find((a) => a.id === o.activityId)!,
            original,
          ),
        )
      : editor.stayCandidates
        ? editor.stayCandidates.map((id) => candidate(hotels.find((a) => a.id === id)!))
        : [candidate(hotels.find((a) => a.id === initial.activityId) ?? blank())],
  );
  const drafts = useRef(new Map<string, Candidate>());
  const [index, select] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.activityId === initial.activityId),
    ),
  );
  const [chosen, choose] = useState(original?.comparing ? undefined : original?.activityId);
  const [dates, setDates] = useState<Dates>(
    editor.stayDates ?? { checkIn: initial.date!, checkOut: initial.endDate! },
  );
  // Dragging the stay to other dates while its form is open.
  const [dragged, setDragged] = useState(editor.stayDates);
  if (editor.stayDates !== dragged) {
    setDragged(editor.stayDates);
    if (editor.stayDates) setDates(editor.stayDates);
  }
  const [arrival, setArrival] = useState(original?.arrival);
  const [departure, setDeparture] = useState(original?.departure);
  const [notes, setNotes] = useState(original?.notes);
  const [assigned, assign] = useState(original?.travelerIds);
  const [manual, setManual] = useState(!!original);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [alternative, setAlternative] = useState("");
  const [name, setName] = useState("");
  const [wide, setWide] = useState(false);
  const formElement = useRef<HTMLFormElement>(null);
  const active = options[index]!;
  const property = active.property;
  const multi = options.length > 1;
  const primary = multi ? options.find((o) => o.activityId === chosen) : options[0];
  const current = primary ?? options[0]!;
  const validDates =
    !!dates.checkIn &&
    dates.checkIn >= trip.startDate &&
    dates.checkIn <= trip.endDate &&
    dates.checkOut > dates.checkIn &&
    dates.checkOut <= addDays(trip.endDate, 1);
  const auto =
    validDates && !manual
      ? defaultGuests(trip, travelerId, dates.checkIn, arrival || current.property.policyIn)
      : undefined;
  const guests = (manual ? assigned : auto) ?? trip.travelers.map((t) => t.id);
  const person = trip.travelers.find((t) => t.id === travelerId);
  const info = nightInfo(trip, initial.date!, person?.id);
  const [override, setOverride] = useState(false);
  const [status, setStatus] = useState<NightOverride["status"] | "">(
    info.override?.status ?? (info.leg ? "" : "No accommodation needed"),
  );
  const [reason, setReason] = useState(info.override?.reason ?? "");
  const changed = !editor.fresh && editor.dirty;
  const price = money(active, dates);
  const beforePrice =
    original && stayOptions(original).find((o) => o.activityId === active.activityId)?.quote;
  const priceChanged =
    beforePrice &&
    (beforePrice.amount !== active.quote?.amount ||
      beforePrice.basis !== active.basis ||
      beforePrice.currency !== active.currency);
  const stay: HotelStay = {
    ...newRow(trip, initial.id),
    ...dates,
    notes,
    arrival,
    departure,
    activityId: current.activityId,
    comparing: !primary || undefined,
    travelerIds: guests.length < trip.travelers.length ? guests : undefined,
    options: options.map(({ activityId, quote, deadline, link, notes }) => ({
      activityId,
      quote,
      deadline,
      link,
      notes,
    })),
    bookings: options.flatMap((o) => (o.booking ? [o.booking] : [])),
  };
  const missing = original && validDates ? missingAfterEdit(trip, original, stay) : [];
  const stale = options.filter((o) => o.quote && !sameDates(o.quote.dates, dates));
  const pending = options.filter((o) => !hotels.some((a) => a.id === o.activityId));
  const update = (changes: Partial<Candidate>) => {
    setOptions(options.map((o, i) => (i === index ? { ...o, ...changes } : o)));
    dirty();
  };
  useEffect(() => {
    const media = window.matchMedia("(min-width: 851px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (visible)
      formElement.current
        ?.querySelector<HTMLElement>("input[placeholder='Hotel or place to stay'], input[type=date], select")
        ?.focus({ preventScroll: true });
  }, [visible]);
  const available = hotels.filter((a) => !options.some((o) => o.activityId === a.id));
  function addOption() {
    const hotel = available.find((a) => a.id === alternative) ?? { ...blank(), name: name.trim() };
    if (!hotel.name) return setError("Name a hotel or select a saved place.");
    setOptions([
      ...options,
      drafts.current.get(hotel.id) ?? { ...candidate(hotel), currency: active.currency },
    ]);
    select(options.length);
    if (!multi) choose(original ? active.activityId : undefined);
    setAlternative("");
    setName("");
    setAdding(false);
    setError("");
    dirty();
  }
  function focusField(i: number, field: string) {
    select(i);
    requestAnimationFrame(() => {
      const input = formElement.current?.querySelector<HTMLInputElement>("input[name=" + field + "]");
      const details = input?.closest("details");
      if (details) details.open = true;
      input?.focus();
      input?.scrollIntoView({ block: "center" });
    });
  }
  async function submit() {
    setError("");
    try {
      if (override) {
        const forId = info.override && !info.override.travelerId ? undefined : person?.id;
        return await save(
          changeNight(trip, initial.date!, forId, status || undefined, reason),
          initial.date!,
        );
      }
      if (adding) return addOption();
      if (!validDates)
        throw Error(
          "Choose a check-in during the trip and a later checkout by " +
            formatDate(addDays(trip.endDate, 1)) +
            ".",
        );
      if (trip.travelers.length && !guests.length) throw Error("Select at least one traveler.");
      for (const [i, o] of options.entries()) {
        if (o.quote && (!o.quote.dates.checkIn || o.quote.dates.checkOut <= o.quote.dates.checkIn)) {
          focusField(i, "price");
          throw Error("Confirm the quote for the new dates.");
        }
        if (o.quote && !/^[A-Z]{3}$/.test(o.currency)) {
          focusField(i, "currency");
          throw Error("Enter a three-letter currency for " + o.property.name + ", such as JPY.");
        }
        if (o.link && (!URL.canParse(o.link) || !/^https?:\/\//i.test(o.link))) {
          focusField(i, "bookingLink");
          throw Error("Start the booking link with https:// or http://.");
        }
      }
      await save(
        saveStay(
          trip,
          stay,
          pending.map((o) => o.property),
        ),
        dates.checkIn,
      );
    } catch (e) {
      setError(message(e, "Couldn’t save this stay."));
    }
  }

  return {
    ...props,
    active,
    addOption,
    adding,
    alternative,
    arrival,
    assign,
    available,
    beforePrice,
    blank,
    changed,
    choose,
    chosen,
    dates,
    deleting,
    departure,
    drafts,
    error,
    formElement,
    guests,
    hotels,
    index,
    info,
    initial,
    missing,
    multi,
    name,
    notes,
    options,
    original,
    override,
    pending,
    person,
    price,
    priceChanged,
    primary,
    property,
    reason,
    select,
    setAdding,
    setAlternative,
    setArrival,
    setDates,
    setDeleting,
    setDeparture,
    setError,
    setManual,
    setName,
    setNotes,
    setOptions,
    setOverride,
    setReason,
    setStatus,
    stale,
    status,
    stay,
    submit,
    trip,
    update,
    validDates,
    wide,
  };
}
export type StayFormState = ReturnType<typeof useStayForm>;
