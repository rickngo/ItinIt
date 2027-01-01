import { useMemo } from "react";
import { type AgendaItem, type CalendarDay, type Leg, modeOf, transportFor, type Trip } from "@/lib/model";
import { useAirportCities } from "../../ui/hooks/useAirportCities";
import type { AgendaOptions } from "../agendaProps";
import { dayNames, ridesOf } from "./dayNames";
import { dayPlaces } from "./DayPlaces";

type Days = { own: AgendaItem[]; clock: Parameters<typeof dayNames>[0]["clock"]; dates: CalendarDay[] };

/** What each day is called, from its activities, stay and transport. */
export function useDayNames(trip: Trip, traveler: AgendaOptions["travelerId"], { own, clock, dates }: Days) {
  const places = useMemo(() => dayPlaces(own), [own]);
  const legs = useMemo(() => transportFor(trip, traveler).flatMap((ride) => ride.legs), [trip, traveler]);
  const cities = useAirportCities(legs.some((leg) => modeOf(trip, leg).type === "Flight"));
  const names = useMemo(() => {
    const placeOf = (leg: Leg, end: "from" | "to") => {
      const place = leg.route[end].trim();
      return modeOf(trip, leg).type === "Flight" ? cities?.[place.toUpperCase()] : place.split(",")[0];
    };
    const rides = ridesOf(legs, dates, placeOf);
    return dayNames({ days: dates, plans: places, items: own, rides, clock });
  }, [trip, legs, cities, dates, places, own, clock]);
  return { places, names };
}
