"use client";
import { useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Shapes,
  GripVertical,
  List,
  LayoutGrid,
  Plus,
  Search,
} from "lucide-react";
import ActivityCollection, { ActivityFilters, QuickActivity, type ActivityActions } from "./ActivityCollection";
import { activityRows, matches, compare, type ActivityView } from "./activityRows";
import { transportLegs } from "./TripLogistics";
import { InterestButton } from "./ActivityInterest";
import type { ActivityInterest } from "@/lib/cloud";
import { startActivityDrag, endActivityDrag } from "./agendaDrag";
import { itemIcon, subcategories, transportPresets } from "./itemIcons";
import { categoryNames } from "./Forms";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  stayOptions, stayStatus, staysFor,
  reusableActivities,
  savedTransportModes,
  formatDate,
  formatTime,
  type Item,
  type Category,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
export type LibrarySection = "activity" | "hotel" | "transport";
export type LibraryMemory = {
  activities?: ActivityView;
  query: string;
  region: string;
  tag: string;
  view: "list" | "cards";
  sortOrder: "az" | "za";
};
const sectionTitles = {
  activity: "Activities",
  hotel: "Saved accommodation",
  transport: "Transport modes",
};
export default function Library({
  trip,
  entries,
  actions,
  onExpand,
  onAddStay, travelerId,
  memory,
  onEdit,
  onUseReusable,
  onUseTransportPreset,
  onAdd,
  disabled,
  full,
  colors,
  section = "activity",
  interestByActivity,
  viewer,
  viewerName,
  onToggleInterest,
  interestDisabled,
}: {
  actions: ActivityActions;
  section?: LibrarySection;
  entries: Item[];
  onExpand: () => void;
  onAddStay: (id?: string) => void;
  travelerId: string;
  memory: Map<string, LibraryMemory>;
  interestByActivity: Map<string, ActivityInterest[]>;
  viewer: string;
  viewerName: string;
  onToggleInterest: (id: string) => void;
  interestDisabled: boolean;
  trip: Trip;
  onEdit: (id: string) => void;
  onUseReusable: (id: string) => void;
  onUseTransportPreset: (name: string, subcategory: string, activityId?: string) => void;
  onAdd: (kind: Category) => void;
  colors: Palette;
  disabled: boolean;
  full?: boolean;
}) {
  const memoryKey = trip.id + "/" + section;
  const [generalOpen, setGeneralOpen] = useState(false);
  const general = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!generalOpen) return;
    function closeOutside(event: Event) {
      if (!general.current?.contains(event.target as Node)) setGeneralOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [generalOpen]);
  const previous = memory.get(memoryKey);
  const [query, search] = useState(previous?.query || ""),
    [region, chooseRegion] = useState(section === "transport" ? "" : previous?.region ?? ""),
    [tag, chooseTag] = useState(section === "transport" ? "" : previous?.tag ?? "");
  const creating = section === "activity" && !!actions.entry;
  const [activities, setActivities] = useState<ActivityView>(previous?.activities ?? {});
  const [view, setView] = useState<"list" | "cards">(previous?.view || "list");
  const [sortOrder, setSortOrder] = useState<"az" | "za">(
    previous?.sortOrder || "az",
  );
  useEffect(() => {
    memory.set(memoryKey, { query, region, tag, view, sortOrder, activities });
  }, [memory, memoryKey, query, region, tag, view, sortOrder, activities]);
  const noun = section === "transport" ? "transport mode" : section;
  const groupActivities = section === "activity";
  const sidebarTitle = section === "hotel" ? "Stays" : section === "transport" ? "Transport" : "Activities";
  const legs = !full && section === "transport"
    ? transportLegs(entries).filter((entry) =>
        [entry.title, entry.route?.from, entry.route?.to]
          .join(" ").toLowerCase().includes(query.toLowerCase()),
      )
    : [];
  const rows = groupActivities ? activityRows(trip, entries, interestByActivity) : [];
  const { filters, sort = "name" } = activities;
  const matching = new Map(rows.filter(r => matches(r, query, filters)).map(r => [r.a.id, r]));
  const hasFilters = Boolean(query.trim() || region || tag || Object.values(filters ?? {}).some(f => f.length));
  const reusable = section === "activity" ? reusableActivities(trip) : [];
  const reusableIds = new Set(reusable.map((a) => a.id));
  const sectionItems = section === "transport"
    ? savedTransportModes(trip)
    : trip.activities.filter(
        (a) => (a.kind === "food" ? "activity" : a.kind) === section,
      );
  const persistedIds = new Set(sectionItems.map((a) => a.id));
  const presets: SavedActivity[] = section === "transport"
    ? transportPresets.map(([name, subcategory]) =>
        sectionItems.find((a) => a.name === name && a.subcategory === subcategory) ?? {
          id: "preset:" + name,
          tripId: trip.id,
          revision: 1,
          kind: "transport",
          name,
          subcategory,
          regionId: null,
          categoryIds: [],
        },
      )
    : [];
  const presetIds = new Set(presets.map((preset) => preset.id));
  const library = [
    ...sectionItems.filter((a) => !reusableIds.has(a.id) && !presetIds.has(a.id)),
    ...presets,
    ...(full ? reusable : []),
  ]
    .map((a) => {
      const visits = trip.visits.filter((v) =>
        v.plan.kind === "activity"
          ? v.plan.activityId === a.id
          : v.plan.candidateActivityIds.includes(a.id),
      );
      const stays = staysFor(trip, travelerId).filter(s => stayOptions(s).some(o => o.activityId === a.id));
      const idea = trip.dayIdeas.some((i) => i.activityId === a.id);
      return {
        a,
        stays,
        planned: stays.length > 0 || visits.length > 0 || idea,
        regionName: trip.regions.find((r) => r.id === a.regionId)?.name || "",
      };
    })
    .filter(
      ({ a, regionName }) => groupActivities ? reusableIds.has(a.id) || matching.has(a.id) :
        (!query ||
          [a.name, regionName, a.subRegion, a.address]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (!region || a.regionId === region) &&
        (!tag ||
          a.kind === tag ||
          a.categoryIds.includes(tag) ||
          tag === "sub:" + a.subcategory),
    );
  const sortedLibrary = [...library].sort((x, y) => {
    const order = compare(matching.get(x.a.id)?.[sort] ?? x.a.name, matching.get(y.a.id)?.[sort] ?? y.a.name);
    return sortOrder === "az" ? order : -order;
  });
  const templates = sortedLibrary.filter(({ a }) => reusableIds.has(a.id));
  const grouped = groupActivities || (!full && section === "hotel");
  const planned = sortedLibrary.filter(
    ({ a, planned }) => grouped && !reusableIds.has(a.id) && planned,
  );
  const available = sortedLibrary.filter(
    ({ a, planned }) => !reusableIds.has(a.id) && (!grouped || !planned),
  );

  function renderEntry({
    a,
    regionName, stays,
  }: (typeof library)[number]) {
    const isReusable = reusableIds.has(a.id);
    const isPreset = presetIds.has(a.id);
    const showInterest =
      section === "activity" && (!isReusable || persistedIds.has(a.id));
    const Icon = itemIcon(a.kind, a.subcategory);
    const categories = [
      a.subcategory || categoryNames[a.kind],
      ...trip.categories
        .filter((c) => a.categoryIds.includes(c.id))
        .map((c) => c.name),
    ].join(" · ");
    const people = interestByActivity.get(a.id) ?? [];
    const editButton = (
      <button
        key={a.id}
        className="idea-card"
        onClick={() => {
          if (isPreset && a.subcategory)
            onUseTransportPreset(a.name, a.subcategory, persistedIds.has(a.id) ? a.id : undefined);
          else if (isReusable) onUseReusable(a.id);
          else if (groupActivities) actions.schedule(a);
          else if (!full && section === "hotel") onAddStay(a.id);
          else onEdit(a.id);
        }}
        disabled={disabled}
        draggable={!disabled && section !== "transport"}
        onDragStart={(e) => startActivityDrag(e, a.id)}
        onDragEnd={endActivityDrag}
      >
        <span
          className="category-icon library-swatch"
          role="img"
          aria-label={a.subcategory || categoryNames[a.kind]}
          title={a.subcategory || categoryNames[a.kind]}
          style={colorStyle(categoryColor(a.kind, a.categoryIds, colors))}
        >
          <Icon size={17} />
        </span>
        <span className="library-name">
          <strong>
            {a.name}
          </strong>
          <small className="compact-meta">
            {[regionName, a.subRegion, categories].filter(Boolean).join(" · ")}
          </small>
        </span>
        {full && view === "list" && (
          <>
            {section !== "transport" && (
              <span className="column-region">{regionName || "—"}</span>
            )}
            {section === "activity" && (
              <span className="column-subregion">{a.subRegion || "—"}</span>
            )}
            <span className="column-category">{section === "hotel" ? stays.map(s =>
              formatDate(s.checkIn) + " – " + formatDate(s.checkOut) + " · " +
              (s.comparing ? "Option" : s.activityId === a.id ? stayStatus(s) : "Backup")).join(" / ") || "Unplanned" : categories}</span>
          </>
        )}
      </button>
    );
    if (!showInterest) return editButton;
    return (
      <div className="library-entry" key={a.id}>
        <div className="interest-row">
          {editButton}
          <InterestButton
            people={people}
            viewer={viewer}
            viewerName={viewerName}
            name={a.name}
            disabled={interestDisabled}
            onToggle={() => onToggleInterest(a.id)}
          />
        </div>
      </div>
    );
  }

  const searchLabel = "Search " + (full ? sectionTitles[section] : sidebarTitle).toLowerCase();
  const searchField = (
    <label className="search-input">
      <Search size={15} />
      <input
        aria-label={searchLabel}
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={full ? groupActivities ? "Search activities or places" : "Search" : searchLabel}
      />
    </label>
  );
  const layoutToggle = (
    <div className="library-layout" role="group" aria-label="Library layout">
      <button
        type="button"
        aria-label="List view"
        aria-pressed={view === "list"}
        onClick={() => setView("list")}
      >
        <List size={16} />
      </button>
      <button
        type="button"
        aria-label="Card view"
        aria-pressed={view === "cards"}
        onClick={() => setView("cards")}
      >
        <LayoutGrid size={15} />
      </button>
    </div>
  );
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
      {groupActivities && sort !== "name" && <option value="column" disabled>{sort}</option>}
      <option value="az">A → Z</option>
      <option value="za">Z → A</option>
    </select>
  );

  const activityFilters = groupActivities && (
    <ActivityFilters rows={rows} filters={filters ?? {}} viewer={viewer}
      update={filters => setActivities({ ...activities, filters })}
      clear={() => { search(""); setActivities({ ...activities, filters: {} }); }} />
  );
  if (groupActivities && full) return (
    <ActivityCollection trip={trip} actions={actions} rows={rows} settings={activities} update={setActivities}
      query={query} view={view} descending={sortOrder === "za"} colors={colors} viewer={viewer}
      viewerName={viewerName} toggle={onToggleInterest} interestDisabled={interestDisabled} disabled={disabled}
      search={searchField} layout={layoutToggle} filters={activityFilters}
      sort={(key, descending) => {
        setSortOrder((descending ?? (sort === key && sortOrder === "az")) ? "za" : "az");
        setActivities({ ...activities, sort: key });
      }}
      routines={<details className="activity-submenu">
        <summary>Reusable activities</summary>
        <button className="activity-link" onClick={actions.manage}>Manage</button>
        <div className="activity-submenu-items">{templates.map(renderEntry)}</div>
      </details>}
    />
  );
  return (
    <section
      className={"ideas" + (full ? " full" : "") + (" " + section + "-library")}
    >
      <div className="shelf-heading">
        <h2>{full ? sectionTitles[section] : sidebarTitle}</h2>
        {full && <span className="count">{sectionItems.length + presets.filter((preset) => !persistedIds.has(preset.id)).length}</span>}
        {!full && (
          <div className="shelf-actions">
            {groupActivities && (
              <div className="general" ref={general} onKeyDown={event => {
                if (generalOpen && event.key === "Escape") {
                  event.preventDefault();
                  setGeneralOpen(false);
                  trigger.current?.focus();
                }
              }}>
                <button className="icon" ref={trigger} aria-label="General" aria-expanded={generalOpen}
                  aria-controls="general-activities" onClick={() => setGeneralOpen(!generalOpen)}>
                  <Shapes size={16} />
                </button>
                {!generalOpen && <span className="hint" aria-hidden="true">General</span>}
                <div id="general-activities" role="group" aria-label="General activities" hidden={!generalOpen}>
                  {reusable.map(a => (
                    <button key={a.id} disabled={disabled} draggable={!disabled}
                      onDragStart={event => startActivityDrag(event, a.id)}
                      onDragEnd={() => { endActivityDrag(); setGeneralOpen(false); }}
                      onClick={() => {
                        setGeneralOpen(false);
                        trigger.current?.focus();
                        onUseReusable(a.id);
                      }}>
                      <GripVertical size={14} />{a.name}
                      <small>{a.suggestedDuration} min</small>
                    </button>
                  ))}
                  <button className="manage-general" onClick={() => { setGeneralOpen(false); actions.manage(); }}>Manage</button>
                </div>
              </div>
            )}
            <button className="icon" aria-label={"Expand " + sidebarTitle} onClick={onExpand}>
              <Maximize2 size={15} />
            </button>
            <span className="hint" aria-hidden="true">Expand</span>
          </div>
        )}
        {full && (
          <button
            type="button"
            disabled={disabled}
            className="primary library-new"
            aria-label={`New ${noun}`}
            onClick={() => onAdd(section)}
          >
            <Plus size={16} aria-hidden="true" /> New
          </button>
        )}
        {full && sortControl}
        {full && layoutToggle}
      </div>
      {!full && searchField}
      {groupActivities ? <div className="sidebar-filters">{activityFilters}</div> : <div className="library-filters">
        {section !== "transport" && (
          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) => chooseRegion(e.target.value)}
          >
            <option value="">All regions</option>
            {trip.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
        {section !== "transport" && (
          <select
            aria-label="Filter by category"
            value={tag}
            onChange={(e) => chooseTag(e.target.value)}
          >
            <option value="">Categories</option>
            {Object.entries(categoryNames)
              .filter(
                ([key]) =>
                  key === section,
              )
              .map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            <optgroup label="Subcategories">
              {subcategories[section].map((sub) => (
                <option key={sub} value={"sub:" + sub}>
                  {sub}
                </option>
              ))}
            </optgroup>
            {trip.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {full && searchField}
      </div>}
      {!full && (
        <div className="library-tools">
          <button
            type="button"
            className="library-add-icon"
            disabled={disabled}
            aria-label={groupActivities ? "Add activity with details" : section === "hotel" ? "Add stay" : "New transport mode"}
            title={groupActivities ? "Add activity with details" : section === "hotel" ? "Add stay" : "New transport mode"}
            onClick={() => groupActivities ? actions.setEntry(actions.entry ?? {name:""}) : section === "hotel" ? onAddStay() : onAdd(section)}
          >
            <Plus size={17} aria-hidden="true" />
          </button>
          {sortControl}
          {layoutToggle}
        </div>
      )}
      {creating && <QuickActivity actions={actions} disabled={disabled}
        cancel={() => actions.setEntry()} added={() => actions.setEntry()} />}
      <div className={`idea-list view-${view}`}>
        {legs.length > 0 && (
          <div className="sidebar-legs">
            <h3>Scheduled legs</h3>
            {legs.map(leg => (
              <button key={leg.id} disabled={disabled} onClick={() => onEdit(leg.id)}>
                {leg.route ? leg.route.from + " → " + leg.route.to : leg.title}
                <small>{formatDate(leg.date!)} · {formatTime(leg.time!)}</small>
              </button>
            ))}
          </div>
        )}
        {!full && section === "transport" && available.length > 0 && <h3>Transport modes</h3>}
        {full && view === "list" && (
          <div
            className={
              "library-columns" +
              (section === "activity" ? " with-interest" : "")
            }
          >
            <span className="column-name">Name</span>
            {section !== "transport" && (
              <span className="column-region">Region</span>
            )}
            {full && section === "activity" && (
              <span className="column-subregion">Subregion</span>
            )}
            <span className="column-category">{section === "hotel" ? "Stay dates · Status" : "Category"}</span>

          </div>
        )}
        {grouped && (
          <details className="activity-submenu" open>
            <summary>
              Unplanned <span className="count">{available.length}</span>
            </summary>
            <div className="activity-submenu-items">
              {available.map(renderEntry)}
              {!available.length && library.length > 0 && <p className="shelf-caption">No unplanned {section === "hotel" ? "hotels" : "activities"}.</p>}
            </div>
          </details>
        )}
        {planned.length > 0 && (
          <details className="activity-submenu" open={hasFilters}>
            <summary>
              Planned <span className="count">{planned.length}</span>
            </summary>
            <div className="activity-submenu-items">
              {planned.map(renderEntry)}
            </div>
          </details>
        )}
        {!grouped && available.map(renderEntry)}
        {!library.length && !legs.length && (
          <p className="shelf-caption">
            {hasFilters ? "No matching " : "No "}{(full ? sectionTitles[section] : sidebarTitle).toLowerCase()}.
          </p>
        )}
      </div>
    </section>
  );
}
