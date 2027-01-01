import { z } from "zod";
import {
  type ActivityId,
  formatDate,
  formatTime,
  type AgendaItem,
  isPlacedActivity,
  type PlacedActivity,
  savedActivities,
  type Trip,
  hoursLabel,
} from "@/lib/model";
import type { ActivityInterest } from "@/lib/cloud";
import { categoryNames } from "../ui/items";
import { sure } from "@/lib/sure";

export const columns = {
  name: "Activity",
  region: "Location",
  category: "Category",
  interest: "Interest",
  status: "Itinerary",
  duration: "Usual duration",
};
export type Column = keyof typeof columns;
export const sortChoices = (headings: Record<Column, string> = columns) =>
  (Object.keys(columns) as Column[]).map((value) => ({
    value,
    label: value === "name" ? "Name" : value === "status" ? facets.status : headings[value],
  }));
const column = z.enum(Object.keys(columns) as Column[]);
export const columnSettings = z.object({
  hidden: z.array(column),
  widths: z.partialRecord(column, z.number()),
});
export const initialColumns: z.infer<typeof columnSettings> = { hidden: ["duration"], widths: {} };
export const facets = {
  region: "Region",
  subRegion: "Subregion",
  category: "Category",
  subcategory: "Subcategory",
  status: "Status",
  people: "Interested travelers",
  count: "Interest count",
  duration: "Usual duration",
};
export type Facet = keyof typeof facets;
export type Filters = Partial<Record<Facet, string[]>>;
export const groupFields = ["region", "subRegion", "category", "status"] as const;
export type ActivityGroup = "" | (typeof groupFields)[number];
export type ActivityView = {
  filters?: Filters;
  sort?: Column;
};
export function durationLabel(minutes: number | "") {
  if (!minutes) return "";
  return [minutes >= 60 && Math.floor(minutes / 60) + "h", minutes % 60 && (minutes % 60) + "m"]
    .filter(Boolean)
    .join(" ");
}
export function placementTime(visit: PlacedActivity, range = false) {
  if (!visit.time) return visit.parentId ? "Possible stop" : "Anytime";
  return range ? hoursLabel(visit.time, visit.endTime) : formatTime(visit.time);
}

export const placementLabel = (visit: PlacedActivity) =>
  formatDate(visit.date, { month: "short", day: "numeric" }) + " · " + placementTime(visit);

function placedActivityIds(plan: PlacedActivity) {
  if (plan.kind === "visit" && plan.options) return plan.options.map((o) => o.id);
  return plan.activityId ? [plan.activityId] : [];
}

export const visitsTo = (items: AgendaItem[], id: ActivityId) =>
  items.filter(isPlacedActivity).filter((visit) => placedActivityIds(visit).includes(id));

export function isOption(plan: PlacedActivity) {
  return plan.kind === "visit" && !!plan.options;
}

export function bookedActivity(plan: PlacedActivity, id: ActivityId) {
  if (plan.kind === "idea") return false;
  return plan.options ? !!plan.optionBookings?.some((b) => b.activityId === id) : plan.booked;
}

export function mismatchedActivity(plan: PlacedActivity, id: ActivityId) {
  return plan.kind === "visit" && plan.mismatchedBookings.some((b) => b.activityId === id);
}

export function activityRows(trip: Trip, items: AgendaItem[], interests: Map<string, ActivityInterest[]>) {
  const placements = new Map<string, PlacedActivity[]>();
  for (const v of items) {
    if (!isPlacedActivity(v)) continue;
    for (const id of placedActivityIds(v)) {
      const list = placements.get(id) ?? [];
      list.push(v);
      placements.set(id, list);
    }
  }
  return savedActivities(trip)
    .filter((a) => a.kind === "activity" || a.kind === "food")
    .map((a) => {
      const visits = (placements.get(a.id) ?? []).sort((x, y) =>
        (x.date + x.time).localeCompare(y.date + y.time),
      );
      const booked = visits.filter((v) => bookedActivity(v, a.id));
      const people = interests.get(a.id) ?? [];
      const region = a.region ?? "";
      const category = categoryNames[a.kind];
      const status = visits.length ? "Planned" : "Unplanned";
      const duration = a.suggestedDuration ?? ("" as const);
      const values: Record<Facet, string[]> = {
        region: [region],
        subRegion: [a.subRegion || ""],
        category: [category],
        subcategory: [a.subcategory || ""],
        status: [
          status,
          ...visits.map((v) => (isOption(v) ? "Option" : v.time ? "Timed" : "Anytime")),
          ...(booked.length ? ["Booked"] : []),
          ...(visits.length > 1 ? ["Multiple visits"] : []),
        ],
        duration: [durationLabel(duration)],
        people: people.map((p) => p.userId),
        count: [String(people.length)],
      };
      const search = [a.name, region, a.subRegion, a.address, category, a.subcategory]
        .join(" ")
        .toLowerCase();
      return {
        a,
        visits,
        booked,
        people,
        values,
        search,
        region,
        subRegion: a.subRegion || "",
        category,
        status,
        duration,
        interest: people.length,
        name: a.name,
      };
    });
}
export type ActivityRow = ReturnType<typeof activityRows>[number];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const compare = (a: string | number, b: string | number) => collator.compare(String(a), String(b));
export const compareColumn = (a: string | number, b: string | number, descending: boolean) =>
  Number(a === "") - Number(b === "") || (descending ? -1 : 1) * compare(a, b);

const groupKey = (value: string) => value.trim().toLowerCase();

export function hasMultipleRegions(rows: ActivityRow[]) {
  return new Set(rows.map((row) => groupKey(row.region))).size > 1;
}

export function activityGroups(rows: ActivityRow[], field: ActivityGroup) {
  const groups = new Map<string, { key: string; label: string; items: ActivityRow[] }>();
  for (const row of rows) {
    const label = field ? row[field].trim() : "";
    const key = JSON.stringify([field, groupKey(label)]);
    const section = groups.get(key) ?? { key, label, items: [] };
    section.items.push(row);
    groups.set(key, section);
  }
  return [...groups.values()].sort(
    (a, b) => Number(!a.label) - Number(!b.label) || compare(a.label, b.label),
  );
}

export function matches(row: ActivityRow, query: string, filters: Filters = {}) {
  return (
    row.search.includes(query.trim().toLowerCase()) &&
    (Object.keys(filters) as Facet[]).every(
      (k) => !filters[k]?.length || sure(filters[k]).some((value) => row.values[k].includes(value)),
    )
  );
}
