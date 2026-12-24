import { expect, test } from "vitest";
import {
  type ActivityGroup,
  activityGroups,
  activityRows,
  compareColumn,
  type Filters,
  hasMultipleRegions,
  matches,
} from "../../components/library/activityRows";
import { agendaItems } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { manyRegions } from "../trips";

test("groups, sorts and searches activities, with missing values last", () => {
  const names = (list: { name: string }[]) => list.map((r) => r.name);
  const trip = manyRegions(sampleTrip);
  const all = activityRows(trip, [], new Map());
  const shape = (rows: typeof all, field: ActivityGroup) =>
    activityGroups(rows, field).map((g) => [g.label, g.items.length]);
  expect(shape(all, "")).toEqual([["", 18]]);
  expect(shape(all, "subRegion")).toEqual([["", 18]]);
  expect(shape(activityRows(trip, agendaItems(trip), new Map()), "status").map(([label]) => label)).toEqual([
    "Planned",
    "Unplanned",
  ]);
  const regions = activityGroups(all, "region").map((g) => g.label);
  expect(regions[0]).toBe("Arashiyama");
  expect(regions.at(-1)).toBe("");
  expect(hasMultipleRegions(all)).toBe(true);

  // Capitals and spaces don't make another group, and numbers count as numbers.
  const [first, second, third] = all;
  const three = [
    { ...first, name: "Stop 10", subRegion: "Old town" },
    { ...second, name: "Stop 9", subRegion: "" },
    { ...third, name: "stop 2", subRegion: " old Town " },
  ];
  expect(shape(three, "subRegion")).toEqual([
    ["Old town", 2],
    ["", 1],
  ]);
  const sorted = (column: "name" | "subRegion", descending: boolean) =>
    names([...three].sort((a, b) => compareColumn(a[column], b[column], descending)));
  expect(sorted("name", false)).toEqual(["stop 2", "Stop 9", "Stop 10"]);
  expect(sorted("name", true)).toEqual(["Stop 10", "Stop 9", "stop 2"]);
  expect(sorted("subRegion", false).at(-1)).toBe("Stop 9");
  expect(sorted("subRegion", true).at(-1)).toBe("Stop 9");

  // A search looks at the region too. Choices of one filter add up, different filters narrow down.
  const found = (query: string, filters?: Filters) => all.filter((r) => matches(r, query, filters)).length;
  expect(found(" HIGASHIYAMA ")).toBe(3);
  expect(found("", { region: ["Higashiyama"] })).toBe(3);
  expect(found("", { region: ["Higashiyama", "Arashiyama"], status: [] })).toBe(6);
  expect(found("", { region: ["Higashiyama"], status: ["Booked"] })).toBe(0);
});
