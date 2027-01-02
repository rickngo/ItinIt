import cities from "./data/airport-cities.json";
import names from "./data/airport-names.json";
import zones from "./data/airport-zones.json";
import type { Place } from "./model";
import { fold } from "./places";
import { ranked } from "./ranked";
import { sure } from "./sure";

const cityOf: Record<string, string> = cities;
const zoneOf: Record<string, string> = zones;
const airports = Object.entries(names).map(([code, name]) => {
  const city = cityOf[code] ?? "";
  const words = fold(name);
  const short = name.replace(/ International Airport$/, " Airport");
  const area = !city || words.includes(fold(city)) ? short : city + ", " + short;
  const key = code.toLowerCase();
  return {
    code,
    key,
    area,
    starts: [fold(city), words, key],
    text: " " + fold(city) + " " + words,
  };
});

const placeOf = ({ code, area }: { code: string; area: string }): Place => ({
  name: code,
  area,
  zones: [sure(zoneOf[code])],
  airport: true,
});

export function airportWithCode(code: string) {
  const airport = airports.find((known) => known.code === code.trim().toUpperCase());
  return airport && placeOf(airport);
}

export function findAirports(query: string): Place[] {
  const wanted = fold(query);
  if (!wanted) return [];
  const found = ranked(airports.length, (i) => {
    const { key, starts, text } = sure(airports[i]);
    if (key === wanted) return -1;
    if (starts.some((start) => start.startsWith(wanted))) return i;
    return text.includes(" " + wanted) ? i * 10 : undefined;
  });
  return found.map((i) => placeOf(sure(airports[i])));
}
