"use client";
import { useEffect, useState } from "react";
import {
  Bookmark,
  List,
  LayoutGrid,
  Plus,
  Search,
} from "lucide-react";
import { InterestButton } from "./ActivityInterest";
import type { ActivityInterest } from "@/lib/cloud";
import { startActivityDrag, endActivityDrag } from "./agendaDrag";
import { itemIcon, subcategories, transportPresets } from "./itemIcons";
import { categoryNames } from "./Forms";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  reusableActivities,
  savedTransportModes,
  type Category,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
export type LibrarySection = "activity" | "hotel" | "transport";
export type LibraryMemory = {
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
  interestError,
}: {
  section?: LibrarySection;
  memory: Map<string, LibraryMemory>;
  interestByActivity: Map<string, ActivityInterest[]>;
  viewer: string;
  viewerName: string;
  onToggleInterest: (id: string) => void;
  interestDisabled: boolean;
  interestError?: string;
  trip: Trip;
  onEdit: (id: string) => void;
  onUseReusable: (id: string) => void;
  onUseTransportPreset: (name: string, subcategory: string, activityId?: string) => void;
  onAdd: (kind: Category) => void;
  colors: Palette;
  disabled: boolean;
  full?: boolean;
}) {
  const memoryKey = [trip.id, section, full ? "full" : "sidebar"].join("/");
  const previous = memory.get(memoryKey);
  const [query, search] = useState(previous?.query || ""),
    [region, chooseRegion] = useState(section === "transport" ? "" : previous?.region ?? ""),
    [tag, chooseTag] = useState(section === "transport" ? "" : previous?.tag ?? "");
  const [view, setView] = useState<"list" | "cards">(previous?.view || "list");
  const [sortOrder, setSortOrder] = useState<"az" | "za">(
    previous?.sortOrder || "az",
  );
  useEffect(() => {
    memory.set(memoryKey, { query, region, tag, view, sortOrder });
  }, [memory, memoryKey, query, region, tag, view, sortOrder]);
  const noun = section === "transport" ? "transport mode" : section;
  const groupActivities = section === "activity";
  const sidebar = groupActivities && !full;
  const hasFilters = Boolean(query.trim() || region || tag);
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
    ...reusable,
  ]
    .map((a) => {
      const visits = trip.visits.filter((v) =>
        v.plan.kind === "activity"
          ? v.plan.activityId === a.id
          : v.plan.candidateActivityIds.includes(a.id),
      );
      const stays = trip.stays.filter((s) => s.activityId === a.id);
      const idea = trip.dayIdeas.some((i) => i.activityId === a.id);
      return {
        a,
        planned: stays.length > 0 || visits.length > 0 || idea,
        regionName: trip.regions.find((r) => r.id === a.regionId)?.name || "",
      };
    })
    .filter(
      ({ a, regionName }) =>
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
    const order = x.a.name.localeCompare(y.a.name, undefined, {
      sensitivity: "base",
      numeric: true,
    });
    return sortOrder === "az" ? order : -order;
  });
  const templates = sortedLibrary.filter(({ a }) => reusableIds.has(a.id));
  const planned = sortedLibrary.filter(
    ({ a, planned }) => groupActivities && !reusableIds.has(a.id) && planned,
  );
  const available = sortedLibrary.filter(
    ({ a, planned }) => !reusableIds.has(a.id) && (!groupActivities || !planned),
  );

  function renderEntry({
    a,
    regionName,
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
          else (isReusable ? onUseReusable : onEdit)(a.id);
        }}
        disabled={disabled}
        draggable={!disabled && section !== "transport"}
        onDragStart={(e) => startActivityDrag(e, a.id, a.suggestedDuration)}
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
            <span className="column-category">{categories}</span>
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

  const searchField = (
    <label className="search-input">
      <Search size={15} />
      <input
        aria-label={`Search ${sectionTitles[section].toLowerCase()}`}
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={full ? "Search" : `Search ${sectionTitles[section].toLowerCase()}`}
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
      value={sortOrder}
      onChange={(event) => setSortOrder(event.target.value as "az" | "za")}
    >
      <option value="az">A → Z</option>
      <option value="za">Z → A</option>
    </select>
  );

  return (
    <section
      className={"ideas" + (full ? " full" : "") + (" " + section + "-library")}
    >
      <div className="shelf-heading">
        <span className="shelf-symbol">
          <Bookmark size={18} />
        </span>
        <h2>{sectionTitles[section]}</h2>
        <span className="count">{sectionItems.length + presets.filter((preset) => !persistedIds.has(preset.id)).length}</span>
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
      <div className="library-filters">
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
                  key === section || (section === "activity" && key === "food"),
              )
              .map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            <optgroup label="Subcategories">
              {(section === "activity"
                ? [...subcategories.activity, ...subcategories.food]
                : subcategories[section]
              ).map((sub) => (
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
      </div>
      {sidebar && (
        <div className="library-tools">
          <button
            type="button"
            className="library-add-icon"
            disabled={disabled}
            aria-label="Add activity with details"
            title="Add activity with details"
            onClick={() => onAdd(section)}
          >
            <Plus size={17} aria-hidden="true" />
          </button>
          {sortControl}
          {layoutToggle}
        </div>
      )}
      <div className={`idea-list view-${view}`}>
        {view === "list" && (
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
            <span className="column-category">Category</span>

          </div>
        )}
        {groupActivities && (
          <details className="activity-submenu" open>
            <summary>
              Unplanned <span className="count">{available.length}</span>
            </summary>
            <div className="activity-submenu-items">
              {available.map(renderEntry)}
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
        {templates.length > 0 && (
          <details className="activity-submenu" open={hasFilters}>
            <summary>Reusable</summary>
            <div className="activity-submenu-items">
              {templates.map(renderEntry)}
            </div>
          </details>
        )}
        {!groupActivities && available.map(renderEntry)}
        {!library.length && (
          <p className="shelf-caption">
            No matching {sectionTitles[section].toLowerCase()}.
          </p>
        )}
      </div>
      {section === "activity" && interestError && (
        <p role="alert" className="error">
          {interestError}
        </p>
      )}
    </section>
  );
}
