"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { ActivityInterest } from "@/lib/cloud";
import {
  type Category,
  type AgendaItem,
  type Journey,
  journeysFor,
  savedActivities,
  stayOptions,
  staysFor,
  type Trip,
} from "@/lib/model";
import type { Palette } from "../ui/CategoryColors";
import { SidebarHeading } from "../ui/CollectionHeading";
import { subcategories } from "../ui/itemIcons";
import { JourneyList, journeyRow } from "../transport/Transport";
import { type FacetList, FilterMenu } from "../ui/FilterMenu";
import { LayoutToggle } from "../ui/ViewMenu";
import { SortMenu } from "../ui/ListMenus";
import ActivityCollection from "./ActivityCollection";
import type { ActivityActions } from "./activityActions";
import { activityFacets } from "./activityFilters";
import { activityRows, type ActivityView, type Column, compare, matches, sortChoices } from "./activityRows";
import { HotelCollection, type HotelOrder } from "./HotelCollection";
import { QuickItemRow } from "./QuickItemRow";
import { LibraryEntry, type LibraryRow, type Occurrence } from "./LibraryEntry";
import { QuickActivity } from "./QuickActivity";

export type LibrarySection = "activity" | "hotel" | "transport";

type HotelFilters = Record<"region" | "category", string[]>;

export type LibraryMemory = {
  activities?: ActivityView;
  hotelOrder?: HotelOrder;
  hotelsDescending?: boolean;
  query: string;
  hotels: HotelFilters;
  view: "list" | "cards";
  sortOrder: "az" | "za";
};

const sectionTitles = {
  activity: "Activities",
  hotel: "Saved hotels",
};

/** Saved activities, hotels and transport beside the calendar, or one kind of them in full. */
export default function Library({
  trip,
  entries,
  actions,
  typePicker,
  mixed,
  onAddJourney,
  onJourney,
  onAddStay,
  onOpenStay,
  onCompareHotels,
  travelerId,
  memory,
  onEdit,
  onQuick,
  onAdd,
  disabled,
  full,
  colors,
  section = "activity",
  interestByActivity,
  viewer,
  onToggleInterest,
  interestDisabled,
}: {
  actions: ActivityActions;
  typePicker?: ReactNode;
  mixed?: boolean;
  onAddJourney: () => void;
  onJourney: (journey: Journey) => void;
  section?: Exclude<LibrarySection, "transport">;
  entries: AgendaItem[];
  onOpenStay: (id: string, activityId: string) => void;
  onCompareHotels: (ids: string[]) => void;
  onAddStay: (id?: string) => void;
  travelerId: string;
  memory: Map<string, LibraryMemory>;
  interestByActivity: Map<string, ActivityInterest[]>;
  viewer: string;
  onToggleInterest: (id: string) => void;
  interestDisabled: boolean;
  trip: Trip;
  onEdit: (id: string) => void;
  /** Opens a quick item for the itinerary, to be named. */
  onQuick: () => void;
  onAdd: (kind: Category) => void;
  colors: Palette;
  disabled: boolean;
  full?: boolean;
}) {
  const memoryKey = trip.id + "/" + (mixed ? "all" : section);
  const previous = memory.get(memoryKey);
  const [query, search] = useState(previous?.query || ""),
    [hotelFilters, chooseHotels] = useState(previous?.hotels ?? { region: [], category: [] });
  const creating = section === "activity" && !!actions.entry;
  const [activities, setActivities] = useState<ActivityView>(previous?.activities ?? {});
  const [view, setView] = useState<"list" | "cards">(previous?.view || "list");
  const [hotelOrder, setHotelOrder] = useState<HotelOrder>(previous?.hotelOrder ?? "saved");
  const [hotelsDescending, setHotelsDescending] = useState(previous?.hotelsDescending ?? false);
  const [sortOrder, setSortOrder] = useState<"az" | "za">(previous?.sortOrder || "az");
  useEffect(() => {
    memory.set(memoryKey, {
      query,
      hotels: hotelFilters,
      view,
      sortOrder,
      hotelOrder,
      hotelsDescending,
      activities,
    });
  }, [memory, memoryKey, query, hotelFilters, view, sortOrder, hotelOrder, hotelsDescending, activities]);
  const createButton = useRef<HTMLButtonElement>(null);
  const groupActivities = section === "activity";
  const sidebarTitle = section === "hotel" ? "Stays" : "Activities";
  const rows = groupActivities ? activityRows(trip, entries, interestByActivity) : [];
  const { filters, sort = "name" } = activities;
  const matching = new Map(rows.filter((r) => matches(r, query, filters)).map((r) => [r.a.id, r]));
  const hasFilters = Boolean(
    query.trim() ||
    hotelFilters.region.length ||
    hotelFilters.category.length ||
    Object.values(filters ?? {}).some((f) => f.length),
  );
  const sectionItems = savedActivities(trip).filter((a) =>
    mixed ? a.kind !== "transport" : (a.kind === "food" ? "activity" : a.kind) === section,
  );
  const journeys = mixed
    ? journeysFor(trip, travelerId)
        .map((j) => journeyRow(trip, j))
        .filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.order - b.order)
    : [];
  const library = sectionItems
    .map((a) => {
      const visits = trip.visits.filter((v) =>
        v.plan.kind === "activity" ? v.plan.activityId === a.id : v.plan.candidateActivityIds.includes(a.id),
      );
      const stays = staysFor(trip, travelerId).filter((s) =>
        stayOptions(s).some((o) => o.activityId === a.id),
      );
      const ideas = trip.dayIdeas.filter((i) => i.activityId === a.id);
      const flexible = full ? [] : ideas.filter((i) => i.placement.kind === "day");
      return {
        a,
        stays,
        flexible,
        scheduled: stays.length > 0 || visits.length > 0 || ideas.length > flexible.length,
        regionName: trip.regions.find((r) => r.id === a.regionId)?.name || "",
      };
    })
    .filter(({ a, regionName }) =>
      a.kind !== "hotel"
        ? matching.has(a.id)
        : (!query ||
            [a.name, regionName, a.subRegion, a.address]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase())) &&
          (!hotelFilters.region.length || hotelFilters.region.includes(a.regionId ?? "")) &&
          (!hotelFilters.category.length || hotelFilters.category.includes(a.subcategory ?? "")),
    );
  const sortedLibrary = [...library].sort((x, y) => {
    const order = compare(matching.get(x.a.id)?.[sort] ?? x.a.name, matching.get(y.a.id)?.[sort] ?? y.a.name);
    return sortOrder === "az" ? order : -order;
  });
  const grouped = groupActivities || (!full && section === "hotel");
  const planned = sortedLibrary.filter(({ scheduled }) => grouped && scheduled);
  const available = sortedLibrary.filter(
    ({ scheduled, flexible }) => !grouped || (!scheduled && !flexible.length),
  );

  const anytime = sortedLibrary
    .flatMap((row) =>
      row.flexible.flatMap((idea) =>
        idea.placement.kind === "day" ? [{ row, id: idea.id, day: idea.placement.date }] : [],
      ),
    )
    .sort((a, b) => a.day.localeCompare(b.day));

  const shared = {
    actions,
    section,
    full,
    view,
    colors,
    disabled,
    viewer,
    interestByActivity,
    interestDisabled,
    onToggleInterest,
    onEdit,
    onAddStay,
  };
  const renderEntry = (row: LibraryRow, occurrence?: Occurrence) => (
    <LibraryEntry key={occurrence?.id ?? row.a.id} {...row} occurrence={occurrence} {...shared} />
  );

  const searchLabel = mixed
    ? "Search library"
    : "Search " + (full ? sectionTitles[section] : sidebarTitle).toLowerCase();
  const searchField = (
    <label className="search-input">
      <Search size={16} />
      <input
        aria-label={searchLabel}
        value={query}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !query) return;
          e.preventDefault();
          search("");
        }}
        placeholder={
          full ? (groupActivities ? "Search activities" : "Search hotel or area") : "Search library"
        }
      />
    </label>
  );
  const layoutToggle = <LayoutToggle view={view} change={setView} />;
  const toggle = (key: keyof HotelFilters) => (value: string) =>
    chooseHotels({
      ...hotelFilters,
      [key]: hotelFilters[key].includes(value)
        ? hotelFilters[key].filter((v) => v !== value)
        : [...hotelFilters[key], value],
    });
  const areas = trip.regions.filter((r) => sectionItems.some((a) => a.regionId === r.id));
  const hotelFacets: FacetList = [
    ...(areas.length
      ? [
          {
            key: "region",
            label: "Region",
            choices: areas.map((r) => ({ value: r.id, label: r.name })),
            chosen: hotelFilters.region,
            toggle: toggle("region"),
          },
        ]
      : []),
    {
      key: "category",
      label: "Category",
      choices: subcategories.hotel.map((name) => ({ value: name, label: name })),
      chosen: hotelFilters.category,
      toggle: toggle("category"),
    },
  ];
  // Saved hotels in the Library sort by name only.
  const sortProps = {
    choices: groupActivities ? sortChoices() : sortChoices().slice(0, 1),
    value: groupActivities ? sort : "name",
    descending: sortOrder === "za",
    change: (key: Column, descending: boolean) => {
      setSortOrder(descending ? "za" : "az");
      setActivities({ ...activities, sort: key });
    },
  } as const;

  const list = groupActivities
    ? activityFacets({
        rows,
        viewer,
        filters: filters ?? {},
        update: (filters) => setActivities({ ...activities, filters }),
      })
    : mixed
      ? []
      : hotelFacets;
  const filterProps = {
    facets: list,
    clear: () => {
      search("");
      chooseHotels({ region: [], category: [] });
      setActivities({ ...activities, filters: {} });
    },
  };
  const filterMenu = <FilterMenu {...filterProps} />;
  if (groupActivities && full)
    return (
      <ActivityCollection
        trip={trip}
        actions={actions}
        rows={rows}
        settings={activities}
        query={query}
        view={view}
        descending={sortOrder === "za"}
        colors={colors}
        viewer={viewer}
        toggle={onToggleInterest}
        interestDisabled={interestDisabled}
        disabled={disabled}
        search={searchField}
        layout={layoutToggle}
        filters={filterMenu}
        sort={(key, descending) => {
          setSortOrder((descending ?? (sort === key && sortOrder === "az")) ? "za" : "az");
          setActivities({ ...activities, sort: key });
        }}
      />
    );
  if (full)
    return (
      <HotelCollection
        key={travelerId}
        viewer={viewer}
        hotels={sectionItems}
        open={actions.selected}
        rows={library}
        disabled={disabled}
        search={searchField}
        filters={filterMenu}
        layout={layoutToggle}
        cards={view === "cards"}
        searching={hasFilters}
        filterKey={JSON.stringify([query.trim(), hotelFilters])}
        order={hotelOrder}
        descending={hotelsDescending}
        sort={(order, descending) => {
          setHotelOrder(order);
          setHotelsDescending(descending);
        }}
        onCreate={() => onAdd("hotel")}
        onEdit={onEdit}
        onAdd={onAddStay}
        onOpen={onOpenStay}
        onCompare={onCompareHotels}
      />
    );
  // The Library's filters and order stay inside its search.
  const viewOptions = !mixed && (
    <div className="library-options">
      <FilterMenu {...filterProps} compact />
      <SortMenu {...sortProps} compact />
    </div>
  );
  return (
    <section className={"ideas " + section + "-library"}>
      <SidebarHeading
        action={mixed ? "New" : groupActivities ? "New activity" : "Add stay"}
        search={searchField}
        options={viewOptions}
        typePicker={typePicker}
        createMenu={
          mixed && (
            <div popover="auto" id="library-create" onClick={(e) => e.currentTarget.hidePopover()}>
              <button onClick={() => actions.setEntry({ name: "" })}>New activity</button>
              <button onClick={() => onAdd("hotel")}>New hotel</button>
              <button onClick={onAddJourney}>Add transport</button>
            </div>
          )
        }
        entry={
          creating && (
            <QuickActivity
              actions={actions}
              disabled={disabled}
              cancel={() => {
                actions.setEntry();
                requestAnimationFrame(() => createButton.current?.focus());
              }}
              added={() => actions.setEntry()}
            />
          )
        }
        buttonRef={createButton}
        creating={creating}
        disabled={disabled}
        onCreate={() => (groupActivities ? actions.setEntry({ name: "" }) : onAddStay())}
      />
      <div className="idea-list view-list">
        {grouped && available.length > 0 && (
          <details className="activity-submenu" open>
            <summary>
              Unplanned <span className="count">{available.length}</span>
            </summary>
            <div className="activity-submenu-items">{available.map((row) => renderEntry(row))}</div>
          </details>
        )}
        {anytime.length > 0 && (
          <details className="activity-submenu" open={hasFilters}>
            <summary>
              Anytime <span className="count">{anytime.length}</span>
            </summary>
            <div className="activity-submenu-items">{anytime.map((item) => renderEntry(item.row, item))}</div>
          </details>
        )}
        {planned.length > 0 && (
          <details className="activity-submenu" open={hasFilters || section === "hotel"}>
            <summary>
              Scheduled <span className="count">{planned.length}</span>
            </summary>
            <div className="activity-submenu-items">{planned.map((row) => renderEntry(row))}</div>
          </details>
        )}
        {!grouped && available.map((row) => renderEntry(row))}
        {journeys.length > 0 && (
          <details className="activity-submenu journeys" open>
            <summary>
              Transport <span className="count">{journeys.length}</span>
            </summary>
            <JourneyList rows={journeys} disabled={disabled} onOpen={onJourney} />
          </details>
        )}
        {!library.length && !journeys.length && (
          <p className="shelf-caption">
            {hasFilters
              ? mixed
                ? "No matching items."
                : "No matching " + sidebarTitle.toLowerCase() + "."
              : groupActivities
                ? "Save an idea here, or use + beside a day to schedule it."
                : "Save a hotel by name or pick a night to plan a stay."}
          </p>
        )}
      </div>
      {groupActivities && <QuickItemRow disabled={disabled} open={onQuick} />}
    </section>
  );
}
