import { useState } from "react";
import { useScoped } from "../ui/hooks/useScoped";
import { useStored } from "../ui/hooks/useStored";
import {
  type ActivityGroup,
  activityGroups,
  type ActivityRow,
  compare,
  compareColumn,
  groupFields,
  hasMultipleRegions,
  matches,
} from "./activityRows";
import type { LibraryView } from "./libraryMemory";

const nothing = new Set<string>();

function useFolding(library: LibraryView) {
  const [folded, setFolded] = useState(nothing);
  const scope = JSON.stringify([library.query, library.activities.filters]);
  const [searchFolded, setSearchFolded] = useScoped(scope, nothing);
  const collapsed = library.filtered ? searchFolded : folded;
  function fold(keys: string[], close: boolean) {
    const next = new Set(collapsed);
    for (const key of keys) {
      if (close) next.add(key);
      else next.delete(key);
    }
    (library.filtered ? setSearchFolded : setFolded)(next);
  }
  return { collapsed, fold };
}

/** What the page of activities shows, in which order and under which headings. */
export function useActivityGroups(
  rows: ActivityRow[],
  library: LibraryView,
  recent: string[],
  viewer: string,
) {
  const { activities, query, sortOrder } = library;
  const { sort = "name", filters } = activities;
  const stored = useStored("itinit.group.activities." + viewer);
  const preferred: ActivityGroup = groupFields.find((field) => field === stored.value) ?? "";
  const shown = rows.filter((r) => matches(r, query, filters));
  const matching = new Set(shown.map((r) => r.a.id));
  const pinned = recent.flatMap((id) => rows.filter((row) => row.a.id === id));
  const rest = shown.filter((r) => !recent.includes(r.a.id));
  const canGroupRegions = hasMultipleRegions(rows);
  const chosen = preferred === "region" && !canGroupRegions ? "" : preferred;
  const field = chosen === "region" && !hasMultipleRegions(rest) ? "" : chosen;
  function sortValue(row: ActivityRow) {
    if (sort === "region" && field === "region") return row.subRegion;
    if (sort === "category" && field === "category") return row.a.subcategory ?? "";
    return row[sort];
  }
  const sorted = rest.toSorted(
    (a, b) => compareColumn(sortValue(a), sortValue(b), sortOrder === "za") || compare(a.name, b.name),
  );
  const groups = activityGroups(sorted, field);
  const { collapsed, fold } = useFolding(library);
  const order = [...pinned, ...groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.items))].map(
    (row) => row.a.id,
  );
  return {
    pinned,
    groups,
    total: rows.length,
    shown: shown.length,
    matching,
    field,
    chosen,
    choices: groupFields.filter((k) => k !== "region" || canGroupRegions),
    collapsed,
    fold,
    foldAll: (close: boolean) =>
      fold(
        groups.map((g) => g.key),
        close,
      ),
    order,
    bulkIds: order.filter((id) => matching.has(id)),
    failed: stored.failed,
    group: stored.save,
    retry: () => stored.save(preferred),
  };
}
export type ActivityGroups = ReturnType<typeof useActivityGroups>;
