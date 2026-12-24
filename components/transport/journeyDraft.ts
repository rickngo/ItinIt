import {
  addDays,
  daysBetween,
  isCalendarDate,
  type Journey,
  type Route,
  journeysFor,
  makeRange,
  newId,
  newRow,
  type SavedActivity,
  savedTransportModes,
  transportLeg,
  travelClock,
  type Trip,
  zoneForClock,
} from "@/lib/model";
import { transportPresets } from "../ui/itemIcons";
import { ticketInput } from "../visits/TicketTimes";
import type { VisitEditor } from "../planner/useVisitPanels";

export type Clock = ReturnType<typeof ticketInput>;
export type LegDraft = {
  passengers?: string[] | null;
  /** Whether someone chose a place or a zone at each end. */
  startChosen: boolean;
  endChosen: boolean;
  id: string;
  mode: SavedActivity;
  start: Clock;
  end: Clock;
  from: string;
  to: string;
  duration: string;
  booked: boolean;
  reference: string;
  notes: string;
  service: string;
  seat: string;
};

export function modeChoices(trip: Trip) {
  const modes = savedTransportModes(trip);
  const presets = transportPresets.map(
    ([name, subcategory]) =>
      modes.find((m) => m.name === name && m.subcategory === subcategory) ?? {
        ...newRow(trip),
        name,
        subcategory,
        kind: "transport" as const,
        regionId: null,
      },
  );
  return { presets, custom: modes.filter((m) => !presets.some((p) => p.id === m.id)) };
}

export function blankLeg(mode: SavedActivity, date: string, zone: string, route?: Route): LegDraft {
  return {
    id: newId(),
    startChosen: false,
    endChosen: false,
    mode,
    start: { date, time: "", zone },
    end: { date, time: "", zone },
    from: route?.from ?? "",
    to: route?.to ?? "",
    duration: "",
    booked: false,
    reference: "",
    notes: "",
    service: "",
    seat: "",
  };
}

/** The same part at this time. It takes an hour, unless it is known to take longer. */
export function placeLeg(l: LegDraft, day: string, time: string) {
  const range = makeRange(day, time, null, l.start.zone, Number(l.duration) || 60);
  return {
    ...l,
    start: ticketInput(range.start),
    end: ticketInput({ ...range.end, zone: l.end.zone }),
    duration: l.duration || "60",
  };
}

/** The parts of a journey on the itinerary, as its panel edits them. */
export function savedLegs(trip: Trip, journey: Journey, travelerId?: string): LegDraft[] {
  const { presets } = modeChoices(trip);
  return journey.legs.map((link) => {
    const l = transportLeg(trip, link);
    const mode = l.route ? l.mode : (presets.find((m) => m.subcategory === l.mode.subcategory) ?? l.mode);
    const zone = zoneForClock(travelClock(trip, travelerId), l.date, "09:00");
    return {
      ...blankLeg(mode, l.date, zone, l.route),
      id: l.id,
      passengers: l.travelerIds ?? null,
      startChosen: !l.zoneAssumed,
      endChosen: !l.zoneAssumed,
      from: l.route?.from ?? l.mode.address ?? "",
      to: l.route?.to ?? l.mode.name.split(/ to /i).at(1) ?? "",
      start: l.departure
        ? ticketInput(l.departure)
        : { date: l.date, time: "", zone: l.pending!.departureZone },
      end: l.arrival
        ? ticketInput(l.arrival)
        : { date: l.pending!.arrivalDate, time: "", zone: l.pending!.arrivalZone },
      duration:
        l.departure && l.arrival
          ? String((Date.parse(l.arrival.instant) - Date.parse(l.departure.instant)) / 60000)
          : (l.duration?.toString() ?? ""),
      booked: !!l.booking,
      reference: l.booking?.reference ?? "",
      notes: l.notes,
      service: l.service ?? "",
      seat: l.seat ?? "",
    };
  });
}

/** Something new starts as one train, at the time and between the places it was added at. */
export function newLeg({ initial, base, travelerId }: VisitEditor): LegDraft {
  const day = initial.date!;
  const zone = zoneForClock(travelClock(base, travelerId), day, initial.time || "09:00");
  const train = modeChoices(base).presets.find((m) => m.name === "Train")!;
  const leg = blankLeg(train, day, zone, initial.route);
  return initial.time ? placeLeg(leg, day, initial.time) : leg;
}

/** A part that goes on from where the last one ends. */
export function nextLeg(last: LegDraft): LegDraft {
  return {
    ...blankLeg(last.mode, last.end.date, last.end.zone, { from: last.to, to: "" }),
    startChosen: last.endChosen,
    endChosen: last.endChosen,
    passengers: last.passengers,
  };
}

/** Where a new flight starts or ends: out from home first, then back to it. */
export function homeRoute(trip: Trip, home = "", travelerId?: string): Route {
  const flights = journeysFor(trip, travelerId)
    .flatMap((j) => j.legs.map((l) => transportLeg(trip, l)))
    .filter((l) => l.mode.subcategory === "Flight");
  const from = flights.some((l) => l.route?.from === home) ? "" : home;
  const to = from || flights.some((l) => l.route?.to === home) ? "" : home;
  return { from, to };
}

/** Whether this could be an airport, such as HND. */
export const airportCode = (code: string) => /^[a-z]{3}$/i.test(code.trim());

/** What a part is called: its places, as far as they are known. */
export function routeName(l: LegDraft) {
  return l.from.trim() || l.to.trim() ? (l.from.trim() || "…") + " → " + (l.to.trim() || "…") : "";
}

/** The whole journey, from its first place to its last. */
export const journeyName = (legs: LegDraft[]) =>
  routeName({ ...legs[0]!, to: legs.at(-1)!.to }) || "New transport";

export function changeDay(l: LegDraft, date: string) {
  const offset =
    isCalendarDate(l.start.date) && isCalendarDate(l.end.date) ? daysBetween(l.start.date, l.end.date) : 0;
  return {
    start: { ...l.start, date },
    end: { ...l.end, date: isCalendarDate(date) ? addDays(date, offset) : l.end.date },
  };
}
