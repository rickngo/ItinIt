"use client";

import { type ReactNode, useRef } from "react";
import { type AgendaItem, type Journey, journeysFor, savedActivities, type Trip } from "@/lib/model";
import { AddWindow } from "../adding/AddWindow";
import { JourneyList } from "../transport/JourneyList";
import { journeyRow } from "../transport/journeyRows";
import type { Memory } from "../ui/hooks/memory";
import { useAnchoredWindow } from "../ui/hooks/useAnchoredWindow";
import { useFar } from "../ui/hooks/useFar";
import { useSteady } from "../ui/hooks/useSteady";
import { SearchField } from "../ui/lists/SearchField";
import { FilterMenu } from "../ui/lists/FilterMenu";
import { SidebarHeading } from "../ui/lists/ListHeading";
import { SortMenu } from "../ui/lists/ListMenus";
import type { Palette } from "../ui/marks/CategoryColors";
import type { ActivityActions } from "./activityActions";
import { activityFacets } from "./activityFilters";
import type { Interest } from "./ActivityInterest";
import { activityRows, matches, sortChoices } from "./activityRows";
import { hotelFacets, hotelFits } from "./hotelFilters";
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
  hotel: {
    action: "Add stay",
    search: "Search stays",
    noMatch: "No matching stays.",
    empty: "Save a hotel by name or pick a night to plan a stay.",
  },
};

function CreateMenu({ creating }: { creating: readonly (readonly [string, () => void])[] }) {
  return (
    <div popover="auto" id="library-create">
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
  onAddHotel,
  onAddStay,
  onAddJourney,
  onJourney,
}: {
  trip: Trip;
  items: AgendaItem[];
  section: SavedSection | "all";
  travelerId: string;
  memory: Memory<LibraryMemory>;
  typePicker: ReactNode;
  actions: ActivityActions;
  colors: Palette;
  interest: Interest;
  disabled: boolean;
  onEdit: (id: string) => void;
  onQuick: () => void;
  onAddHotel: () => void;
  onAddStay: () => void;
  onAddJourney: () => void;
  onJourney: (journey: Journey) => void;
}) {
  const adding = useAnchoredWindow("--new");
  const library = useLibraryView(memory, trip.id, section);
  const { activities, clear, filtered, query, remember, sortOrder } = library;
  const { filters = {}, sort = "name" } = activities;
  const mixed = section === "all";
  const hotelsOnly = section === "hotel";
  const text = texts[section];
  const rows = hotelsOnly ? [] : activityRows(trip, items, interest.byActivity);
  const matching = new Map(rows.filter((r) => matches(r, query, filters)).map((r) => [r.a.id, r]));
  const saved = savedActivities(trip).filter((a) => mixed || (a.kind === "hotel") === hotelsOnly);
  const lists = sidebarLists({
    trip,
    items: saved.filter((a) => (a.kind === "hotel" ? hotelFits(a, library) : matching.has(a.id))),
    travelerId,
    order: (a) => matching.get(a.id)?.[sort] ?? a.name,
    descending: sortOrder === "za",
  });
  const journeys = mixed
    ? journeysFor(trip, travelerId)
        .map((j) => journeyRow(trip, j))
        .filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.order - b.order)
    : [];
  const rowActions = useSteady({
    details: actions.details,
    edit: onEdit,
    schedule: actions.schedule,
    toggle: (id: string) => void interest.toggle(id),
  });
  const list = useRef<HTMLDivElement>(null);
  useFar(list, ".library-entry", lists);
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
  const facets = hotelsOnly
    ? hotelFacets(saved, library)
    : activityFacets({
        rows,
        viewer: interest.viewer,
        filters,
        update: (filters) => remember({ activities: { ...activities, filters } }),
      });
  const { unplanned, anytime, scheduled } = lists;
  const nothing = !unplanned.length && !anytime.length && !scheduled.length && !journeys.length;
  return (
    <section className={hotelsOnly ? "ideas hotel-library" : "ideas activity-library"}>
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
                choices={hotelsOnly ? sortChoices().slice(0, 1) : sortChoices()}
                value={hotelsOnly ? "name" : sort}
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
                ["New hotel", onAddHotel],
                ["Add transport", onAddJourney],
              ]}
            />
          )
        }
        disabled={disabled}
        create={hotelsOnly ? onAddStay : adding}
      />
      {adding.open && <AddWindow anchor={adding.anchor} onClose={adding.close} />}
      <div className="idea-list view-list" ref={list}>
        <Fold title="Unplanned" count={unplanned.length} open>
          <div className="activity-submenu-items">{unplanned.map((row) => line(row))}</div>
        </Fold>
        <Fold title="Anytime" count={anytime.length} open={filtered}>
          <div className="activity-submenu-items">{anytime.map((item) => line(item.row, item))}</div>
        </Fold>
        <Fold title="Scheduled" count={scheduled.length} open={filtered || hotelsOnly}>
          <div className="activity-submenu-items">{scheduled.map((row) => line(row))}</div>
        </Fold>
        <Fold title="Transport" count={journeys.length} open className=" journeys">
          <JourneyList rows={journeys} disabled={disabled} onOpen={onJourney} />
        </Fold>
        {nothing && <p className="shelf-caption">{filtered ? text.noMatch : text.empty}</p>}
      </div>
      {!hotelsOnly && <QuickItemRow disabled={disabled} open={onQuick} />}
    </section>
  );
}
