import type { Place } from "@/lib/model";
import { searchPlaces } from "../../ui/fields/searchPlaces";
import { sure } from "@/lib/sure";

const countries: Record<string, string> = {
  us: "united states",
  usa: "united states",
  "united states of america": "united states",
  uk: "united kingdom",
  england: "united kingdom",
  scotland: "united kingdom",
  wales: "united kingdom",
  "northern ireland": "united kingdom",
  "great britain": "united kingdom",
  "czech republic": "czechia",
  turkiye: "turkey",
  holland: "netherlands",
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f.]/g, "")
    .trim()
    .toLowerCase();
const parts = (text: string) => text.split(",").map(fold).filter(Boolean);
const countryOf = (names: string[]) => {
  const last = names.at(-1);
  return last && (countries[last] ?? last);
};

const same = (wanted: string[], { name, area }: Place) =>
  [wanted[0], wanted[0] + " city"].includes(fold(name)) &&
  (wanted.length < 2 || countryOf(parts(area || name)) === countryOf(wanted));

/** The city named in a booking, or nothing when it is unknown or there are several. */
export async function findCity(text: string): Promise<Place | undefined> {
  const wanted = parts(text);
  const [city, ...area] = wanted;
  if (!city) return;
  const country = sure(countryOf(wanted));
  const searches = area.length ? [[city, ...area.slice(0, -1), country].join(" "), city] : [city];
  for (const query of new Set(searches)) {
    const [first, ...others] = ((await searchPlaces(query)) ?? []).filter((place) => same(wanted, place));
    if (!first) continue;
    const zones = new Set([first, ...others].flatMap((place) => place.zones));
    return !area.length || zones.size === 1 ? first : undefined;
  }
}
