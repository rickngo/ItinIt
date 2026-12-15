import { formatDate, formatTime, reusableActivities, type Item, type Trip } from "@/lib/model";
import type { ActivityInterest } from "@/lib/cloud";
import { categoryNames } from "./Forms";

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
export type ActivityView = {
  filters?: Filters;
  sort?: Column;
  group?: "" | "region" | "subRegion" | "category" | "status";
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

export function activityRows(
  trip: Trip,
  entries: Item[],
  interests: Map<string, ActivityInterest[]>,
) {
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
          ...visits.map((v) => (v.options ? "Alternative" : v.time ? "Timed" : "Anytime")),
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
export const compare = (a: string | number, b: string | number) =>
  String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

export function matches(row: ActivityRow, query: string, filters: Filters = {}) {
  return (
    row.search.includes(query.trim().toLowerCase()) &&
    (Object.keys(filters) as Facet[]).every(
      (k) => !filters[k]?.length || filters[k]!.some((value) => row.values[k].includes(value)),
    )
  );
}
