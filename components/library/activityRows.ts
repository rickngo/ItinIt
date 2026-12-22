import { formatDate, formatTime, type Item, reusableActivities, type Trip } from "@/lib/model";
import type { ActivityInterest } from "@/lib/cloud";
import { categoryNames } from "../ui/items";

export const columns = {
  name: "Activity",
  region: "Location",
  category: "Category",
  duration: "Duration",
  interest: "Interest",
  status: "Itinerary",
};
export type Column = keyof typeof columns;
export const facets = {
  region: "Region",
  subRegion: "Subregion",
  category: "Category",
  subcategory: "Subcategory",
  status: "Planning status",
  duration: "Duration",
  people: "Interested travelers",
  count: "Interest count",
};
export type Facet = keyof typeof facets;
export type Filters = Partial<Record<Facet, string[]>>;
export const groupFields = ["region", "subRegion", "category", "status"] as const;
export type ActivityGroup = "" | (typeof groupFields)[number];
export type ActivityView = {
  filters?: Filters;
  sort?: Column;
  hidden?: Column[];
  widths?: Partial<Record<Column, number>>;
};
export function durationLabel(minutes: number) {
  return [minutes >= 60 && Math.floor(minutes / 60) + "h", minutes % 60 && (minutes % 60) + "m"]
    .filter(Boolean)
    .join(" ");
}
export function placementLabel(visit: Item, range = false) {
  return (
    formatDate(visit.date!, { month: "short", day: "numeric" }) +
    " · " +
    (visit.time
      ? formatTime(visit.time) + (range && visit.endTime ? "–" + formatTime(visit.endTime) : "")
      : visit.blockId
        ? "Possible stop"
        : "Anytime")
  );
}

export function activityRows(trip: Trip, entries: Item[], interests: Map<string, ActivityInterest[]>) {
  const routines = new Set(reusableActivities(trip).map((a) => a.id));
  const placements = new Map<string, Item[]>();
  for (const v of entries) {
    for (const id of v.options?.map((o) => o.id) ?? (v.activityId ? [v.activityId] : [])) {
      const list = placements.get(id) ?? [];
      list.push(v);
      placements.set(id, list);
    }
  }
  return trip.activities
    .filter((a) => !routines.has(a.id) && (a.kind === "activity" || a.kind === "food"))
    .map((a) => {
      const visits = (placements.get(a.id) ?? []).sort((x, y) =>
        (x.date! + x.time).localeCompare(y.date! + y.time),
      );
      const booked = visits.filter((v) =>
        v.options ? v.optionBookings?.some((b) => b.activityId === a.id) : v.booked,
      );
      const people = interests.get(a.id) ?? [];
      const region = trip.regions.find((r) => r.id === a.regionId)?.name || "";
      const tags = trip.categories.filter((c) => a.categoryIds.includes(c.id)).map((c) => c.name);
      const category = categoryNames[a.kind];
      const status = visits.length ? "Planned" : "Unplanned";
      const duration = a.suggestedDuration ?? 60;
      const values: Record<Facet, string[]> = {
        region: [region],
        subRegion: [a.subRegion || ""],
        category: [category, ...tags],
        subcategory: [a.subcategory || ""],
        status: [
          status,
          ...visits.map((v) => (v.options ? "Option" : v.time ? "Timed" : "Anytime")),
          ...(booked.length ? ["Booked"] : []),
          ...(visits.length > 1 ? ["Multiple visits"] : []),
        ],
        duration: [durationLabel(duration)],
        people: people.map((p) => p.userId),
        count: [String(people.length)],
      };
      const search = [a.name, region, a.subRegion, a.address, category, a.subcategory, ...tags]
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
        category: tags.join(", ") || category,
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
