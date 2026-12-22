"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarPlus, CopyPlus, ChevronRight, GripVertical, Search, SlidersHorizontal } from "lucide-react";
import { HotelCollection, type HotelOrder } from "./HotelCollection";
import { Facets, FilterMenu, LayoutToggle, ViewMenu, type FacetList } from "./ViewMenu";
import { SidebarHeading } from "./CollectionHeading";
import ActivityCollection, {
  activityFacets,
  QuickActivity,
  type ActivityActions,
} from "./ActivityCollection";
import { activityRows, matches, compare, type ActivityView } from "./activityRows";
import { JourneyList, journeyRow } from "./Transport";
import { InterestButton } from "./ActivityInterest";
import type { ActivityInterest } from "@/lib/cloud";
import { startActivityDrag, endActivityDrag } from "./agendaDrag";
import { itemIcon, subcategories } from "./itemIcons";
import { categoryNames } from "./Forms";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  stayOptions,
  stayStatus,
  staysFor,
  reusableActivities,
  formatDate,
  journeysFor,
  type Journey,
  type Item,
  type Category,
  type Trip,
} from "@/lib/model";
export type LibrarySection = "activity" | "hotel" | "transport";
type HotelFilters = Record<"region" | "category", string[]>;
export type LibraryMemory = {
  activities?: ActivityView;
  hotelOrder?: HotelOrder;
  query: string;
  hotels: HotelFilters;
  view: "list" | "cards";
  sortOrder: "az" | "za";
};
const sectionTitles = {
  activity: "Activities",
  hotel: "Saved hotels",
};
export default function Library({
  trip,
  entries,
  actions,
  onExpand,
  typePicker,
  mixed,
  onJourney,
  onAddStay,
  onOpenStay,
  onCompareHotels,
  travelerId,
  memory,
  onEdit,
  onUseReusable,
  onAdd,
  disabled,
  full,
  drawer,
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
  onJourney: (journey?: Journey) => void;
  section?: Exclude<LibrarySection, "transport">;
  entries: Item[];
  onExpand: () => void;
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
  onUseReusable: (id: string) => void;
  onAdd: (kind: Category) => void;
  colors: Palette;
  disabled: boolean;
  full?: boolean;
  drawer: boolean;
}) {
  const desktop = !full && !drawer;
  const memoryKey = trip.id + "/" + (mixed ? "all" : section);
  const previous = memory.get(memoryKey);
  const [query, search] = useState(previous?.query || ""),
    [hotelFilters, chooseHotels] = useState(previous?.hotels ?? { region: [], category: [] });
  const creating = section === "activity" && !!actions.entry;
  const [activities, setActivities] = useState<ActivityView>(previous?.activities ?? {});
  const [view, setView] = useState<"list" | "cards">(previous?.view || "list");
  const [hotelOrder, setHotelOrder] = useState<HotelOrder>(previous?.hotelOrder ?? "saved");
  const [sortOrder, setSortOrder] = useState<"az" | "za">(previous?.sortOrder || "az");
  useEffect(() => {
    memory.set(memoryKey, { query, hotels: hotelFilters, view, sortOrder, hotelOrder, activities });
  }, [memory, memoryKey, query, hotelFilters, view, sortOrder, hotelOrder, activities]);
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
  const reusable = section === "activity" ? reusableActivities(trip) : [];
  const reusableIds = new Set(reusable.map((a) => a.id));
  const sectionItems = trip.activities.filter((a) =>
    mixed ? a.kind !== "transport" : (a.kind === "food" ? "activity" : a.kind) === section,
  );
  const journeys = mixed
    ? journeysFor(trip, travelerId)
        .map((j) => journeyRow(trip, j))
        .filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.order - b.order)
    : [];
  const persistedIds = new Set(sectionItems.map((a) => a.id));
  const library = [...sectionItems.filter((a) => !reusableIds.has(a.id)), ...(full ? reusable : [])]
    .map((a) => {
      const visits = trip.visits.filter((v) =>
        v.plan.kind === "activity" ? v.plan.activityId === a.id : v.plan.candidateActivityIds.includes(a.id),
      );
      const stays = staysFor(trip, travelerId).filter((s) =>
        stayOptions(s).some((o) => o.activityId === a.id),
      );
      const ideas = trip.dayIdeas.filter((i) => i.activityId === a.id);
      const flexible = desktop ? ideas.filter((i) => i.placement.kind === "day") : [];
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
        ? reusableIds.has(a.id) || matching.has(a.id)
        : (!query ||
            [a.name, regionName, a.subRegion, a.address]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase())) &&
          (!hotelFilters.region.length || hotelFilters.region.includes(a.regionId ?? "")) &&
          (!hotelFilters.category.length ||
            hotelFilters.category.some((c) => a.categoryIds.includes(c) || c === "sub:" + a.subcategory)),
    );
  const sortedLibrary = [...library].sort((x, y) => {
    const order = compare(matching.get(x.a.id)?.[sort] ?? x.a.name, matching.get(y.a.id)?.[sort] ?? y.a.name);
    return sortOrder === "az" ? order : -order;
  });
  const templates = sortedLibrary.filter(({ a }) => reusableIds.has(a.id));
  const grouped = groupActivities || (!full && section === "hotel");
  const planned = sortedLibrary.filter(({ a, scheduled }) => grouped && !reusableIds.has(a.id) && scheduled);
  const available = sortedLibrary.filter(
    ({ a, scheduled, flexible }) => !reusableIds.has(a.id) && (!grouped || (!scheduled && !flexible.length)),
  );

  const anytime = sortedLibrary
    .flatMap((row) =>
      row.flexible.flatMap((idea) =>
        idea.placement.kind === "day" ? [{ row, id: idea.id, day: idea.placement.date }] : [],
      ),
    )
    .sort((a, b) => a.day.localeCompare(b.day));

  function renderEntry(
    { a, regionName, stays, scheduled }: (typeof library)[number],
    occurrence?: { id: string; day: string },
  ) {
    const isReusable = reusableIds.has(a.id);
    const showInterest = a.kind !== "hotel" && (!isReusable || persistedIds.has(a.id));
    const Icon = itemIcon(a.kind, a.subcategory);
    const categories = [
      a.subcategory || categoryNames[a.kind],
      ...trip.categories.filter((c) => a.categoryIds.includes(c.id)).map((c) => c.name),
    ].join(" · ");
    const people = interestByActivity.get(a.id) ?? [];
    const stay = stays[0];
    const detail = occurrence
      ? formatDate(occurrence.day, { weekday: "short", month: "short", day: "numeric" })
      : stay
        ? formatDate(stay.checkIn) +
          " · " +
          (stay.comparing ? "Option" : stay.activityId === a.id ? stayStatus(stay) : "Backup")
        : [regionName, a.subRegion, !regionName && !a.subRegion && categories].filter(Boolean).join(" · ");
    const repeat = a.kind !== "hotel" && (occurrence || scheduled);
    const scheduleLabel =
      (a.kind === "hotel" ? "Add stay at " : repeat ? "Add another visit to " : "Schedule ") + a.name;
    const editButton = (
      <button
        key={a.id}
        className="idea-card"
        aria-label={occurrence ? "Edit " + a.name + " · " + detail : undefined}
        onClick={() => {
          if (occurrence) onEdit(occurrence.id);
          else if (desktop) actions.details(a.id);
          else if (isReusable) onUseReusable(a.id);
          else if (groupActivities) actions.schedule(a);
          else if (!full && section === "hotel") onAddStay(a.id);
          else onEdit(a.id);
        }}
        disabled={disabled}
        draggable={!disabled && !occurrence}
        onDragStart={(e) => startActivityDrag(e, a.id)}
        onDragEnd={endActivityDrag}
      >
        {desktop && !occurrence && <GripVertical className="library-grip" size={14} aria-hidden="true" />}
        <span
          className="category-icon library-swatch"
          role="img"
          aria-label={a.subcategory || categoryNames[a.kind]}
          style={colorStyle(categoryColor(a.kind, a.categoryIds, colors))}
        >
          <Icon size={16} />
        </span>
        <span className="library-name">
          <strong>{a.name}</strong>
          <small className="compact-meta">
            {desktop ? detail : [regionName, a.subRegion, categories].filter(Boolean).join(" · ")}
          </small>
        </span>
        {occurrence && <ChevronRight size={16} aria-hidden="true" />}
        {full && groupActivities && view === "list" && (
          <>
            <span className="column-region">{regionName || "—"}</span>
            <span className="column-subregion">{a.subRegion || "—"}</span>
            <span className="column-category">{categories}</span>
          </>
        )}
      </button>
    );
    if (!desktop && !showInterest) return editButton;
    return (
      <div
        className="library-entry"
        key={occurrence?.id ?? a.id}
        data-activity={a.id}
        data-occurrence={occurrence?.id}
      >
        <div className="interest-row">
          {editButton}
          {desktop && (
            <button
              className="icon library-schedule"
              aria-label={scheduleLabel}
              aria-description={detail}
              data-hint={repeat ? "Add another visit" : a.kind === "hotel" ? "Add stay" : "Schedule"}
              disabled={disabled}
              onClick={() => actions.schedule(a)}
            >
              {repeat ? (
                <CopyPlus size={16} aria-hidden="true" />
              ) : (
                <CalendarPlus size={16} aria-hidden="true" />
              )}
            </button>
          )}
          {showInterest && !occurrence && (
            <InterestButton
              people={people}
              viewer={viewer}
              name={a.name}
              disabled={interestDisabled}
              onToggle={() => onToggleInterest(a.id)}
            />
          )}
        </div>
      </div>
    );
  }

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
          full
            ? groupActivities
              ? "Search activities"
              : "Search hotel or area"
            : desktop
              ? "Search library"
              : searchLabel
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
      choices: [
        ...subcategories.hotel.map((sub) => ({ value: "sub:" + sub, label: sub })),
        ...trip.categories.map((c) => ({ value: c.id, label: c.name })),
      ],
      chosen: hotelFilters.category,
      toggle: toggle("category"),
    },
  ];
  const sortControl = (
    <select
      className="library-sort"
      aria-label="Sort by name"
      value={groupActivities && sort !== "name" ? "column" : sortOrder}
      onChange={(event) => {
        setActivities({ ...activities, sort: "name" });
        setSortOrder(event.target.value as "az" | "za");
      }}
    >
      {groupActivities && sort !== "name" && (
        <option value="column" disabled>
          {sort}
        </option>
      )}
      <option value="az">A → Z</option>
      <option value="za">Z → A</option>
    </select>
  );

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
        update={setActivities}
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
        routines={
          <details className="activity-submenu">
            <summary>Reusable activities</summary>
            <button className="activity-link" onClick={actions.manage}>
              Manage
            </button>
            <div className="activity-submenu-items">{templates.map((row) => renderEntry(row))}</div>
          </details>
        }
      />
    );
  if (full)
    return (
      <HotelCollection
        key={travelerId}
        viewer={viewer}
        hotels={sectionItems}
        rows={library}
        disabled={disabled}
        search={searchField}
        filters={filterMenu}
        layout={layoutToggle}
        cards={view === "cards"}
        searching={hasFilters}
        filterKey={JSON.stringify([query.trim(), hotelFilters])}
        order={hotelOrder}
        sort={setHotelOrder}
        onCreate={() => onAdd("hotel")}
        onEdit={onEdit}
        onAdd={onAddStay}
        onOpen={onOpenStay}
        onCompare={onCompareHotels}
      />
    );
  // One menu keeps the Library's filters, order and layout beside its search.
  const viewOptions = desktop && !mixed && (
    <>
      <ViewMenu
        label="Filter and sort"
        icon={<SlidersHorizontal size={16} aria-hidden="true" />}
        count={list.reduce((sum, f) => sum + f.chosen.length, 0)}
        className="icon library-options"
      >
        <Facets {...filterProps} />
        <div className="library-view-row">
          <span>Sort</span>
          {sortControl}
        </div>
        <div className="library-view-row">
          <span>Show as</span>
          {layoutToggle}
        </div>
      </ViewMenu>
    </>
  );
  return (
    <section className={"ideas " + section + "-library"}>
      <SidebarHeading
        title={sidebarTitle}
        action={mixed ? "New" : groupActivities ? "New activity" : "Add stay"}
        search={searchField}
        options={viewOptions}
        typePicker={typePicker}
        createMenu={
          mixed && (
            <div popover="auto" id="library-create" onClick={(e) => e.currentTarget.hidePopover()}>
              <button onClick={() => actions.setEntry({ name: "" })}>New activity</button>
              <button onClick={() => onAdd("hotel")}>New hotel</button>
              <button onClick={() => onJourney()}>Add transport</button>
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
        drawer={drawer}
        creating={creating}
        disabled={disabled}
        onCreate={() => (groupActivities ? actions.setEntry({ name: "" }) : onAddStay())}
        onExpand={onExpand}
      />
      {!desktop && (
        <>
          {!mixed && <div className="sidebar-filters">{filterMenu}</div>}
          <div className="library-tools">
            {sortControl}
            {layoutToggle}
          </div>
        </>
      )}
      <div className={`idea-list view-${view}`}>
        {grouped && (!desktop || available.length > 0) && (
          <details className="activity-submenu" open>
            <summary>
              Unplanned <span className="count">{available.length}</span>
            </summary>
            <div className="activity-submenu-items">
              {available.map((row) => renderEntry(row))}
              {!available.length && library.length > 0 && (
                <p className="shelf-caption">No unplanned {section === "hotel" ? "hotels" : "activities"}.</p>
              )}
            </div>
          </details>
        )}
        {anytime.length > 0 && (
          <details className="activity-submenu" open>
            <summary>
              Anytime <span className="count">{anytime.length}</span>
            </summary>
            <div className="activity-submenu-items">{anytime.map((item) => renderEntry(item.row, item))}</div>
          </details>
        )}
        {planned.length > 0 && (
          <details className="activity-submenu" open={hasFilters || (desktop && section === "hotel")}>
            <summary>
              {desktop ? "Scheduled" : "Planned"} <span className="count">{planned.length}</span>
            </summary>
            <div className="activity-submenu-items">{planned.map((row) => renderEntry(row))}</div>
          </details>
        )}
        {!grouped && available.map((row) => renderEntry(row))}
        {groupActivities && !mixed && (
          <details className="activity-submenu general">
            <summary>
              Reusable <span className="count">{reusable.length}</span>
            </summary>
            <div className="activity-submenu-items" role="group" aria-label="Reusable activities">
              {reusable.map((a) => (
                <button
                  key={a.id}
                  disabled={disabled}
                  draggable={!disabled}
                  onDragStart={(event) => startActivityDrag(event, a.id)}
                  onDragEnd={endActivityDrag}
                  onClick={() => onUseReusable(a.id)}
                >
                  <GripVertical size={14} aria-hidden="true" />
                  {a.name}
                  <small>{a.suggestedDuration} min</small>
                </button>
              ))}
              <button className="manage-general" onClick={actions.manage}>
                Manage
              </button>
            </div>
          </details>
        )}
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
    </section>
  );
}
