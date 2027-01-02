import {
  type LegId,
  type TravelerId,
  addDays,
  daysBetween,
  isCalendarDate,
  type Transport,
  type Mode,
  type Route,
  makeRange,
  newId,
  transportLeg,
  travelClock,
  type Trip,
  usualModes,
  zoneForClock,
} from "@/lib/model";
import { ticketInput } from "../visits/ticket";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { firstOf, sure, lastOf } from "@/lib/sure";

export type Clock = ReturnType<typeof ticketInput>;
export type LegDraft = {
  passengers?: TravelerId[] | null;
  startChosen: boolean;
  endChosen: boolean;
  id: LegId;
  mode: Mode;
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
  return { presets: usualModes, custom: trip.modes };
}

export const modeKey = ({ id, type }: Mode) => id ?? type;

export function blankLeg(mode: Mode, date: string, zone: string, route?: Route): LegDraft {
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

export function placeLeg(l: LegDraft, day: string, time: string) {
  const range = makeRange(day, time, null, l.start.zone, Number(l.duration) || 60);
  return {
    ...l,
    start: ticketInput(range.start),
    end: ticketInput({ ...range.end, zone: l.end.zone }),
    duration: l.duration || "60",
  };
}

export function savedLegs(trip: Trip, transport: Transport): LegDraft[] {
  return transport.legs.map((link) => {
    const l = transportLeg(trip, link);
    return {
      ...blankLeg(l.mode, l.date, l.departureZone, l.route),
      id: l.id,
      passengers: l.travelerIds ?? null,
      startChosen: !l.zoneAssumed,
      endChosen: !l.zoneAssumed,
      start: l.departure ? ticketInput(l.departure) : { date: l.date, time: "", zone: l.departureZone },
      end: l.arrival ? ticketInput(l.arrival) : { date: l.arrivalDate, time: "", zone: l.arrivalZone },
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

export const train = sure(usualModes.find((m) => m.type === "Train"));

export function newLeg({ initial, base, travelerId }: VisitEditor): LegDraft {
  const day = sure(initial.date);
  const zone = zoneForClock(travelClock(base, travelerId), day, initial.time || "09:00");
  const leg = blankLeg(train, day, zone, initial.route);
  return initial.time ? placeLeg(leg, day, initial.time) : leg;
}

export function nextLeg(last: LegDraft): LegDraft {
  return {
    ...blankLeg(last.mode, last.end.date, last.end.zone, { from: last.to, to: "" }),
    startChosen: last.endChosen,
    endChosen: last.endChosen,
    passengers: last.passengers,
  };
}

export function previousLeg(first: LegDraft): LegDraft {
  return {
    ...blankLeg(first.mode, first.start.date, first.start.zone, { from: "", to: first.from }),
    startChosen: first.startChosen,
    endChosen: first.startChosen,
    passengers: first.passengers,
  };
}

export const airportCode = (code: string) => /^[a-z]{3}$/i.test(code.trim());

export function routeName(l: LegDraft) {
  return l.from.trim() || l.to.trim() ? (l.from.trim() || "…") + " → " + (l.to.trim() || "…") : "";
}

export const transportName = (legs: LegDraft[]) =>
  routeName({ ...firstOf(legs), to: lastOf(legs).to }) || "New transport";

export function changeDay(l: LegDraft, date: string) {
  const offset =
    isCalendarDate(l.start.date) && isCalendarDate(l.end.date) ? daysBetween(l.start.date, l.end.date) : 0;
  return {
    start: { ...l.start, date },
    end: { ...l.end, date: isCalendarDate(date) ? addDays(date, offset) : l.end.date },
  };
}
