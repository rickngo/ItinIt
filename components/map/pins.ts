import { lookupsFor, type Lookups } from "./lookups";
import {
  type ActivityId,
  type AgendaItem,
  dayOf,
  hoursLabel,
  isPlacedActivity,
  type ItemId,
  libraryItem,
  type PlacedActivity,
  savedActivities,
  type SavedActivity,
  type StayItem,
  type Trip,
  type VisitId,
  type VisitItem,
} from "@/lib/model";
import { type ActivityRow, placementLabel } from "../library/activityRows";
import { dayName } from "../ui/dayName";
import { type Look, lookOf } from "../ui/items";
import { categoryColor, type Palette } from "../ui/marks/CategoryColors";

export type Pin = {
  id: ItemId;
  activityId?: ActivityId;
  kind: "stop" | "anytime" | "stay" | "idea" | "planned" | "unplanned";
  number?: string;
  parentId?: VisitId;
  day?: string;
  color: string;
  name: string;
  when: string;
  look: Look;
  subcategory?: string;
} & Lookups;

const dayColors = ["#2c6cb0", "#9a4a9e", "#0f7f78", "#c0395b", "#8f6508", "#55657a", "#6a4fc0", "#3c7a35"];
export const colorsOfDays = (days: string[]) =>
  new Map(days.map((day, i) => [day, dayColors[i % dayColors.length] ?? "var(--action)"] as const));

const undecided = (item: PlacedActivity) => item.kind === "visit" && !!item.options && !item.primaryOptionId;
const nowhere = ({ spot, wanted }: Lookups) => !spot && !wanted.length;
const aimless = (item: PlacedActivity) => !!item.itineraryOnly && nowhere(lookupsFor(item));

const appearance = (item: PlacedActivity | StayItem) => ({
  id: item.id,
  activityId: item.activityId,
  name: item.title,
  look: lookOf(item),
  subcategory: item.subcategory,
  ...lookupsFor(item),
});

const lettersInAlphabet = 26;
function letter(i: number): string {
  const last = String.fromCharCode(97 + (i % lettersInAlphabet));
  return i < lettersInAlphabet ? last : letter(Math.floor(i / lettersInAlphabet) - 1) + last;
}

function numbersOf(visits: VisitItem[]) {
  const top = visits.filter(({ parentId }) => !visits.some(({ id }) => id === parentId));
  return new Map(
    top.flatMap((visit, i) => {
      const number = String(i + 1);
      const inside = visits.filter(({ parentId }) => parentId === visit.id);
      return [[visit.id, number] as const, ...inside.map(({ id }, n) => [id, number + letter(n)] as const)];
    }),
  );
}

function stopsOfDay(items: PlacedActivity[], day: string, color: string): Pin[] {
  const all = items.filter((item) => item.kind === "visit");
  const holds = ({ id }: Pick<Pin, "id">) => all.some(({ parentId }) => parentId === id);
  const visits = all
    .filter((visit) => !aimless(visit) || holds(visit))
    .toSorted((a, b) => a.time.localeCompare(b.time));
  const numbers = numbersOf(visits);
  return visits
    .map((visit) => {
      const number = numbers.get(visit.id);
      return {
        ...appearance(visit),
        kind: "stop" as const,
        number,
        parentId: visit.parentId,
        day,
        color,
        when: `${dayName(day)}, stop ${number}, ${hoursLabel(visit.time, visit.endTime)}`,
      };
    })
    .filter((pin) => !(nowhere(pin) && holds(pin)));
}

function pinsOfDay(items: PlacedActivity[], day: string, color: string): Pin[] {
  const here = items.filter((item) => dayOf(item) === day && !undecided(item));
  const anytime = here
    .filter((item) => item.kind === "idea" && !item.parentId && !aimless(item))
    .map((item) => ({
      ...appearance(item),
      kind: "anytime" as const,
      day,
      color,
      when: dayName(day) + ", anytime",
    }));
  return [...stopsOfDay(here, day, color), ...anytime];
}

const during = (days: string[]) => (stay: StayItem) =>
  !stay.comparing && days.some((day) => stay.date <= day && day <= stay.endDate);

function ideaPins(trip: Trip, items: AgendaItem[], colors: Palette): Pin[] {
  const settled = items.filter(isPlacedActivity).filter((item) => !undecided(item));
  const planned = new Set(
    settled.filter((item) => item.kind === "visit" || !item.parentId).map(({ activityId }) => activityId),
  );
  return savedActivities(trip)
    .filter((a) => a.kind !== "stay" && !planned.has(a.id))
    .map((a) => savedPin(trip, a, "idea", "Unplanned", colors));
}

const savedPin = (
  trip: Trip,
  activity: SavedActivity,
  kind: Pin["kind"],
  when: string,
  colors: Palette,
): Pin => ({
  id: activity.id,
  activityId: activity.id,
  kind,
  color: `color-mix(in srgb, ${categoryColor(activity.kind, colors)} 72%, #000)`,
  name: activity.name,
  when,
  look: activity.kind,
  subcategory: activity.subcategory,
  ...lookupsFor(libraryItem(trip, activity)),
});

export function dayPins(
  trip: Trip,
  items: AgendaItem[],
  days: string[],
  dayColors: Map<string, string>,
  colors: Palette,
): Pin[] {
  const placed = items.filter(isPlacedActivity);
  const stays = items.filter((item) => item.kind === "stay").filter(during(days));
  const places = new Map(stays.map((stay) => [stay.activityId, stay]));
  return [
    ...days.flatMap((day) => pinsOfDay(placed, day, dayColors.get(day) ?? "var(--action)")),
    ...[...places.values()].map((stay) => ({
      ...appearance(stay),
      kind: "stay" as const,
      color: "var(--ink)",
      when: "Stay",
    })),
    ...ideaPins(trip, items, colors),
  ];
}

export const activityPins = (trip: Trip, rows: ActivityRow[], colors: Palette): Pin[] =>
  rows.map(({ a, visits: [first] }) =>
    savedPin(trip, a, first ? "planned" : "unplanned", first ? placementLabel(first) : "Unplanned", colors),
  );
