"use client";

import { type ReactNode, useRef } from "react";
import {
  type ItemId,
  type ActivityId,
  type TravelerId,
  type AgendaItem,
  type Transport,
  transportFor,
  savedActivities,
  type Trip,
} from "@/lib/model";
import { AddWindow } from "../adding/AddWindow";
import { TransportItems } from "../transport/TransportItems";
import { transportRow } from "../transport/transportRows";
import type { Memory } from "../ui/hooks/memory";
import { useAnchoredWindow } from "../ui/hooks/useAnchoredWindow";
import { useFar } from "../ui/hooks/useFar";
import { useSteady } from "../ui/hooks/useSteady";
import { SearchField } from "../ui/lists/SearchField";
import { FilterMenu } from "../ui/lists/FilterMenu";
import { SidebarHeading } from "../ui/lists/ListHeading";
import { SortMenu } from "../ui/lists/ListMenus";
import { menuRef } from "../ui/windows/menu";
import type { Palette } from "../ui/marks/CategoryColors";
import type { ActivityActions } from "./activityActions";
import { activityFacets } from "./activityFilters";
import type { Interest } from "./useActivityInterest";
import { activityRows, matches, sortChoices } from "./activityRows";
import { placeToStayFacets, placeToStayFits } from "./placeToStayFilters";
import { type LibraryMemory, type SavedSection, useLibraryView } from "./libraryMemory";
import { QuickItemRow } from "./QuickItemRow";
import { sidebarLists } from "./sidebarLists";
import { type LibraryRow, type Occurrence, SidebarRow } from "./SidebarRow";

const texts = {
  all: {
    action: "New",
    search: "Search library",
    noMatch: "No matching items.",
    empty: "Save an idea here, or use + beside a day to schedule it.",
  },
  activity: {
    action: "New activity",
    search: "Search activities",
    noMatch: "No matching activities.",
    empty: "Save an idea here, or use + beside a day to schedule it.",
  },
  stay: {
    action: "Add stay",
    search: "Search stays",
    noMatch: "No matching stays.",
    empty: "Save a place to stay by name or pick a night to plan a stay.",
  },
};

function CreateMenu({ creating }: { creating: readonly (readonly [string, () => void])[] }) {
  return (
    <div ref={menuRef} popover="manual" id="library-create">
      {creating.map(([name, create]) => (
        <button key={name} popoverTarget="library-create" popoverTargetAction="hide" onClick={create}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Fold({
  title,
  count,
  open,
  className = "",
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <details className={"activity-submenu" + className} open={open}>
      <summary>
        {title} <span className="count">{count}</span>
      </summary>
      {children}
    </details>
  );
}

export function Sidebar({
  trip,
  items,
  section,
  travelerId,
  memory,
  typePicker,
  actions,
  colors,
  interest,
  disabled,
  onEdit,
  onQuick,
  onAddPlaceToStay,
  onAddStay,
  onAddTransport,
  onTransport,
}: {
  trip: Trip;
  items: AgendaItem[];
  section: SavedSection | "all";
  travelerId: TravelerId;
  memory: Memory<LibraryMemory>;
  typePicker: ReactNode;
  actions: ActivityActions;
  colors: Palette;
  interest: Interest;
  disabled: boolean;
  onEdit: (id: ItemId) => void;
  onQuick: () => void;
  onAddPlaceToStay: () => void;
  onAddStay: () => void;
  onAddTransport: () => void;
  onTransport: (transport: Transport) => void;
}) {
  const adding = useAnchoredWindow("--new");
  const library = useLibraryView(memory, trip.id, section);
  const { activities, clear, filtered, query, remember, sortOrder } = library;
  const { filters = {}, sort = "name" } = activities;
  const mixed = section === "all";
  const placesToStayOnly = section === "stay";
  const text = texts[section];
  const rows = placesToStayOnly ? [] : activityRows(trip, items, interest.byActivity);
  const matching = new Map(rows.filter((r) => matches(r, query, filters)).map((r) => [r.a.id, r]));
  const saved = savedActivities(trip).filter((a) => mixed || (a.kind === "stay") === placesToStayOnly);
  const lists = sidebarLists({
    trip,
    items: saved.filter((a) => (a.kind === "stay" ? placeToStayFits(a, library) : matching.has(a.id))),
    travelerId,
    order: (a) => matching.get(a.id)?.[sort] ?? a.name,
    descending: sortOrder === "za",
  });
  const transport = mixed
    ? transportFor(trip, travelerId)
        .map((j) => transportRow(trip, j))
        .filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.order - b.order)
    : [];
  const rowActions = useSteady({
    details: actions.details,
    edit: onEdit,
    schedule: actions.schedule,
    toggle: (id: ActivityId) => void interest.toggle(id),
  });
  const list = useRef<HTMLDivElement>(null);
  useFar(list, ".library-item", lists);
  const line = (row: LibraryRow, occurrence?: Occurrence) => (
    <SidebarRow
      key={occurrence?.id ?? row.a.id}
      {...row}
      occurrence={occurrence}
      actions={rowActions}
      colors={colors}
      disabled={disabled}
      people={interest.byActivity.get(row.a.id)}
      viewer={interest.viewer}
      waiting={interest.disabled}
    />
  );
  const facets = placesToStayOnly
    ? placeToStayFacets(saved, library)
    : activityFacets({
        rows,
        viewer: interest.viewer,
        filters,
        update: (filters) => remember({ activities: { ...activities, filters } }),
      });
  const { unplanned, anytime, scheduled } = lists;
  const nothing = !unplanned.length && !anytime.length && !scheduled.length && !transport.length;
  return (
    <section className={placesToStayOnly ? "ideas place-to-stay-library" : "ideas activity-library"}>
      <SidebarHeading
        action={text.action}
        search={
          <SearchField
            label={text.search}
            placeholder="Search library"
            query={query}
            search={library.search}
          />
        }
        options={
          !mixed && (
            <div className="library-options">
              <FilterMenu facets={facets} clear={clear} compact />
              <SortMenu
                choices={placesToStayOnly ? sortChoices().slice(0, 1) : sortChoices()}
                value={placesToStayOnly ? "name" : sort}
                descending={sortOrder === "za"}
                change={(sort, descending) =>
                  remember({ sortOrder: descending ? "za" : "az", activities: { ...activities, sort } })
                }
                compact
              />
            </div>
          )
        }
        typePicker={typePicker}
        createMenu={
          mixed && (
            <CreateMenu
              creating={[
                ["New activity", adding.show],
                ["New place to stay", onAddPlaceToStay],
                ["Add transport", onAddTransport],
              ]}
            />
          )
        }
        disabled={disabled}
        create={placesToStayOnly ? onAddStay : adding}
      />
      {adding.open && <AddWindow anchor={adding.anchor} onClose={adding.close} />}
      <div className="idea-list view-list" ref={list}>
        <Fold title="Unplanned" count={unplanned.length} open>
          <div className="activity-submenu-items">{unplanned.map((row) => line(row))}</div>
        </Fold>
        <Fold title="Anytime" count={anytime.length} open={filtered}>
          <div className="activity-submenu-items">{anytime.map((item) => line(item.row, item))}</div>
        </Fold>
        <Fold title="Scheduled" count={scheduled.length} open={filtered || placesToStayOnly}>
          <div className="activity-submenu-items">{scheduled.map((row) => line(row))}</div>
        </Fold>
        <Fold title="Transport" count={transport.length} open className=" transport-list">
          <TransportItems rows={transport} disabled={disabled} onOpen={onTransport} />
        </Fold>
        {nothing && <p className="shelf-caption">{filtered ? text.noMatch : text.empty}</p>}
      </div>
      {!placesToStayOnly && <QuickItemRow disabled={disabled} open={onQuick} />}
    </section>
  );
}
