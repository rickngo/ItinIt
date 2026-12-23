import type { FacetList } from "../ui/FilterMenu";
import { type ActivityRow, compare, type Facet, facets, type Filters } from "./activityRows";

type FilterProps = {
  rows: ActivityRow[];
  filters: Filters;
  update: (filters: Filters) => void;
  viewer: string;
};

const facetKeys = Object.keys(facets) as Facet[];

function facetChoices(facet: Facet, rows: ActivityRow[], filters: Filters, viewer: string) {
  const choices = new Set([...rows.flatMap((r) => r.values[facet]), ...(filters[facet] ?? [])]);
  if (facet === "people") choices.add(viewer);
  if (facet === "status") ["Unplanned", "Planned", "Booked"].forEach((s) => choices.add(s));
  // Missing values come last, as in the groups.
  return [...choices].sort((a, b) => Number(!a) - Number(!b) || compare(a, b));
}

export function activityFacets({ rows, filters, update, viewer }: FilterProps): FacetList {
  const people = new Map(rows.flatMap((row) => row.people.map((p) => [p.userId, p.name] as const)));
  const label = (key: Facet, value: string) => {
    if (key === "people") return value === viewer ? "My interest" : people.get(value) || "Traveler";
    if (key === "count") return value + " interested";
    return value || "No " + facets[key].toLowerCase();
  };
  return facetKeys.flatMap((key) => {
    const choices = facetChoices(key, rows, filters, viewer);
    const chosen = filters[key] ?? [];
    return choices.some(Boolean) || chosen.length
      ? [
          {
            key,
            label: facets[key],
            choices: choices.map((value) => ({ value, label: label(key, value) })),
            chosen,
            toggle: (value: string) =>
              update({
                ...filters,
                [key]: chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value],
              }),
          },
        ]
      : [];
  });
}

export const filterCount = (filters: Filters = {}) => Object.values(filters).flat().length;
