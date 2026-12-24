import { z } from "zod";
import {
  formatDate,
  formatTime,
  type AgendaItem,
  isPlacedActivity,
  type PlacedActivity,
  reusableActivities,
  savedActivities,
  type Trip,
} from "@/lib/model";
import type { ActivityInterest } from "@/lib/cloud";
import { categoryNames } from "../ui/items";

export const columns = {
  name: "Activity",
  region: "Location",
  category: "Category",
  interest: "Interest",
  status: "Itinerary",
  duration: "Usual duration",
};
export type Column = keyof typeof columns;
/** What the list can be sorted by, named after its column headings. */
export const sortChoices = (headings: Record<Column, string> = columns) =>
  (Object.keys(columns) as Column[]).map((value) => ({
    value,
    label: value === "name" ? "Name" : value === "status" ? facets.status : headings[value],
  }));
const column = z.enum(Object.keys(columns) as Column[]);
/** Which columns are left out, and the widths somebody gave them. */
export const columnSettings = z.object({
  hidden: z.array(column),
  widths: z.partialRecord(column, z.number()),
});
/** Usual duration is left out until someone turns it on. */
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
export function placementLabel(visit: PlacedActivity, range = false) {
  return (
    formatDate(visit.date, { month: "short", day: "numeric" }) +
    " · " +
    (visit.time
      ? formatTime(visit.time) + (range ? "–" + formatTime(visit.endTime) : "")
      : visit.parentId
        ? "Possible stop"
        : "Anytime")
  );
}

/** The activities a plan is for, which are several while a group is choosing. */
export function placedActivityIds(plan: PlacedActivity) {
  return (plan.kind === "visit" && plan.options?.map((o) => o.id)) || [plan.activityId];
}

export function isOption(plan: PlacedActivity) {
  return plan.kind === "visit" && !!plan.options;
}

export function bookedActivity(plan: PlacedActivity, id: string) {
  if (plan.kind === "idea") return false;
  return plan.options ? !!plan.optionBookings?.some((b) => b.activityId === id) : plan.booked;
}

/** Whether a booking for this activity no longer fits its plan. */
export function mismatchedActivity(plan: PlacedActivity, id: string) {
  return plan.kind === "visit" && plan.mismatchedBookings.some((b) => b.activityId === id);
}

export function activityRows(trip: Trip, entries: AgendaItem[], interests: Map<string, ActivityInterest[]>) {
  const routines = new Set(reusableActivities(trip).map((a) => a.id));
  const placements = new Map<string, PlacedActivity[]>();
  for (const v of entries) {
    if (!isPlacedActivity(v)) continue;
    for (const id of placedActivityIds(v)) {
      const list = placements.get(id) ?? [];
      list.push(v);
      placements.set(id, list);
    }
  }
  return savedActivities(trip)
    .filter((a) => !routines.has(a.id) && (a.kind === "activity" || a.kind === "food"))
    .map((a) => {
      const visits = (placements.get(a.id) ?? []).sort((x, y) =>
        (x.date + x.time).localeCompare(y.date + y.time),
      );
      const booked = visits.filter((v) => bookedActivity(v, a.id));
      const people = interests.get(a.id) ?? [];
      const region = trip.regions.find((r) => r.id === a.regionId)?.name || "";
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
/** Missing values come last in either direction. */
export const compareColumn = (a: string | number, b: string | number, descending: boolean) =>
  Number(a === "") - Number(b === "") || (descending ? -1 : 1) * compare(a, b);

const groupKey = (value: string) => value.trim().toLowerCase();

export function hasMultipleRegions(rows: ActivityRow[]) {
  return new Set(rows.map((row) => groupKey(row.region))).size > 1;
}

// Preserve the current sort within each section. Missing values come last.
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
      (k) => !filters[k]?.length || filters[k]!.some((value) => row.values[k].includes(value)),
    )
  );
}
