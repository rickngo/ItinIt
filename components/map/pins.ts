import type { Wanted } from "@/lib/map/schema";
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
} from "@/lib/model";
import { type ActivityRow, placementLabel } from "../library/activityRows";
import { dayName } from "../ui/dayName";
import { type Look, lookOf } from "../ui/items";
import { categoryColor, type Palette } from "../ui/marks/CategoryColors";

export type Pin = {
  id: ItemId;
  activityId?: ActivityId;
  kind: "stop" | "anytime" | "stay" | "idea" | "planned" | "unplanned";
  number?: number;
  day?: string;
  color: string;
  name: string;
  when: string;
  look: Look;
  subcategory?: string;
  wanted?: Wanted;
};

const dayColors = ["#2c6cb0", "#9a4a9e", "#0f7f78", "#c0395b", "#8f6508", "#55657a", "#6a4fc0", "#3c7a35"];
export const colorsOfDays = (days: string[]) =>
  new Map(days.map((day, i) => [day, dayColors[i % dayColors.length] ?? "var(--action)"] as const));

type Placeable = {
  title: string;
  location: string;
  placeId?: string;
  region?: string;
};

function wantedFor({ title, location, placeId, region }: Placeable): Wanted | undefined {
  if (placeId) return { placeId };
  const words = [title, location, region].map((text) => text?.trim()).filter(Boolean);
  return location.trim() ? { words: [...new Set(words)].join(", ").slice(0, 300) } : undefined;
}

const undecided = (item: PlacedActivity) => item.kind === "visit" && !!item.options && !item.primaryOptionId;
const withoutPlace = (item: PlacedActivity, items: PlacedActivity[]) =>
  !wantedFor(item) && (!!item.itineraryOnly || items.some(({ parentId }) => parentId === item.id));

const appearance = (item: PlacedActivity | StayItem) => ({
  id: item.id,
  activityId: item.activityId,
  name: item.title,
  look: lookOf(item),
  subcategory: item.subcategory,
  wanted: wantedFor(item),
});

function pinsOfDay(items: PlacedActivity[], day: string, color: string): Pin[] {
  const here = items.filter((item) => dayOf(item) === day && !undecided(item) && !withoutPlace(item, items));
  const stops = here
    .filter((item) => item.kind === "visit")
    .toSorted((a, b) => a.time.localeCompare(b.time))
    .map((item, i) => ({
      ...appearance(item),
      kind: "stop" as const,
      number: i + 1,
      day,
      color,
      when: `${dayName(day)}, stop ${i + 1}, ${hoursLabel(item.time, item.endTime)}`,
    }));
  const anytime = here
    .filter((item) => item.kind === "idea" && !item.parentId)
    .map((item) => ({
      ...appearance(item),
      kind: "anytime" as const,
      day,
      color,
      when: dayName(day) + ", anytime",
    }));
  return [...stops, ...anytime];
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
  wanted: wantedFor(libraryItem(trip, activity)),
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

export const keyOf = (wanted: Wanted) => JSON.stringify(wanted);
