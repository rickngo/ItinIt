"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Flag,
  FlagTriangleRight,
  FlagOff,
  FlagTriangleLeft,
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
  formatDate,
  formatTime,
  reusableActivities,
  savedTransportModes,
  type Category,
  type Item,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
export type LibrarySection = "activity" | "hotel" | "transport";
export type LibraryMemory = {
  query: string;
  region: string;
  tag: string;
  status: string;
  view: "list" | "cards";
  name: string;
};
const sectionTitles = {
  activity: "Activities",
  hotel: "Saved accommodation",
  transport: "Transport modes",
};
const statuses = {
  open: { label: "Unscheduled", Icon: FlagOff },
  day: { label: "Day idea", Icon: FlagTriangleRight },
  option: { label: "Alternative", Icon: FlagTriangleLeft },
  planned: { label: "Scheduled", Icon: Flag },
  booked: { label: "Booked", Icon: Flag },
};
export default function Library({
  trip,
  memory,
  entries,
  onSchedule,
  onView,
  onEdit,
  onUseReusable,
  onUseTransportPreset,
  onAdd,
  disabled,
  full,
  colors,
  onQuickAdd,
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
  entries: Item[];
  onSchedule: (activity: SavedActivity) => void;
  onView: (item: Item) => void;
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
  onQuickAdd: (
    title: string,
    kind: Category,
    region: string,
    tags: string[],
    subcategory?: string,
  ) => Promise<void>;
  disabled: boolean;
  full?: boolean;
}) {
  const memoryKey = [trip.id, section, full ? "full" : "sidebar"].join("/");
  const previous = memory.get(memoryKey);
  const [query, search] = useState(previous?.query || ""),
    [region, chooseRegion] = useState(section === "transport" ? "" : previous?.region ?? ""),
    [tag, chooseTag] = useState(section === "transport" ? "" : previous?.tag ?? ""),
    [status, chooseStatus] = useState(section === "transport" ? "" : previous?.status ?? "");
  const [view, setView] = useState<"list" | "cards">(previous?.view || "list");
  const [name, setName] = useState(previous?.name || "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    memory.set(memoryKey, { query, region, tag, status, view, name });
  }, [memory, memoryKey, query, region, tag, status, view, name]);
  const input = useRef<HTMLInputElement>(null);
  const noun = section === "transport" ? "transport mode" : section;
  const sidebar = section === "activity" && !full;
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
      const booked = [...visits, ...stays].some((entry) =>
        entry.bookings.some((b) => b.activityId === a.id),
      );
      const scheduled =
        stays.length > 0 ||
        visits.some(
          (v) =>
            v.plan.kind === "activity" || v.plan.primaryActivityId === a.id,
        );
      const idea = trip.dayIdeas.some((i) => i.activityId === a.id);
      const state: keyof typeof statuses = booked
        ? "booked"
        : scheduled
        ? "planned"
        : idea
        ? "day"
        : visits.length
        ? "option"
        : "open";
      return {
        a,
        state,
        scheduled,
        regionName: trip.regions.find((r) => r.id === a.regionId)?.name || "",
      };
    })
    .filter(
      ({ a, regionName, state, scheduled }) =>
        (!query ||
          [a.name, regionName, a.subRegion, a.address]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (!region || a.regionId === region) &&
        (!tag ||
          a.kind === tag ||
          a.categoryIds.includes(tag) ||
          tag === "sub:" + a.subcategory) &&
        (!status ||
          (status === "planned"
            ? scheduled || state === "booked"
            : state === status)),
    )
    .sort((x, y) => section === "transport"
      ? x.a.name.localeCompare(y.a.name)
      : Number(x.scheduled) - Number(y.scheduled),
    );
  const templates = library.filter(({ a }) => reusableIds.has(a.id));
  const planned = sidebar
    ? library.filter(
        ({ a, state }) => !reusableIds.has(a.id) && state !== "open",
      )
    : [];
  const available = sidebar
    ? library.filter(
        ({ a, state }) => !reusableIds.has(a.id) && state === "open",
      )
    : library.filter(({ a }) => !reusableIds.has(a.id));

  function renderEntry({
    a,
    scheduled,
    state,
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
    const { Icon: StatusIcon, label } = statuses[state];
    const people = interestByActivity.get(a.id) ?? [];
    const editButton = (
      <button
        key={a.id}
        className={"idea-card" + (scheduled && section !== "transport" ? " planned" : "")}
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
        {section !== "transport" && (
          <span
            className={"library-status status-" + state}
            role="img"
            aria-label={label}
            title={label}
          >
            <StatusIcon
              size={16}
              aria-hidden="true"
              fill={state === "booked" ? "currentColor" : "none"}
            />
          </span>
        )}
      </button>
    );
    if (!showInterest) return editButton;
    const dates =
      full && !isReusable
        ? entries
            .filter(
              (i) =>
                i.date &&
                (i.options
                  ? i.options.some((o) => o.id === a.id)
                  : i.activityId === a.id),
            )
            .sort((x, y) =>
              (x.date! + (x.time || "")).localeCompare(
                y.date! + (y.time || ""),
              ),
            )
        : [];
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
        {full && !isReusable && (
          <div className="entry-actions">
            {dates.map((i) => (
              <div key={i.id} className="entry-placement">
                <span>
                  {formatDate(i.date!, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  · {i.time ? formatTime(i.time) : "Anytime"}
                  {i.options ? " · Alternative" : ""}
                </span>
                <button type="button" onClick={() => onView(i)}>
                  View on itinerary
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onEdit(i.id)}
                >
                  Move {i.options ? "slot" : "visit"}
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSchedule(a)}
            >
              {dates.length ? "Add another visit" : "Schedule activity"}
            </button>
          </div>
        )}
      </div>
    );
  }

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
        <button
          type="button"
          disabled={disabled}
          className="outline-new library-add-details"
          aria-label={`Add ${noun} with details`}
          onClick={() => onAdd(section)}
        >
          <Plus size={15} aria-hidden="true" /> Add with details
        </button>
      </div>
      <form
        className="library-quick-add"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || disabled) return;
          setError("");
          setNotice("");
          if (
            sectionItems.some(
              (a) => a.name.toLowerCase() === name.trim().toLowerCase(),
            )
          ) {
            setError(
              "Already saved in this list. Open the existing item to edit or schedule it.",
            );
            return;
          }
          try {
            const custom = trip.categories.find((c) => c.id === tag);
            await onQuickAdd(
              name.trim(),
              tag === "food" ||
                subcategories.food.some((sub) => tag === "sub:" + sub)
                ? "food"
                : section,
              trip.regions.find((r) => r.id === region)?.name || "",
              custom ? [custom.name] : [],
              tag.startsWith("sub:") ? tag.slice(4) : undefined,
            );
            setName("");
            setNotice(
              name.trim() +
                " saved to " +
                sectionTitles[section].toLowerCase() +
                ".",
            );
            search("");
            chooseStatus("");
            input.current?.focus();
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : "Could not save.",
            );
          }
        }}
      >
        <input
          ref={input}
          aria-label={`New ${noun} name`}
          placeholder={`Add ${section === "activity" ? "an" : "a"} ${noun}…`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          readOnly={disabled}
        />
        <button
          aria-label={`Save new ${noun}`}
          disabled={disabled || !name.trim()}
        >
          Save to list
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <small role="status">{notice}</small>}
      <label className="search-input">
        <Search size={15} />
        <input
          aria-label={`Search ${sectionTitles[section].toLowerCase()}`}
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={`Search ${sectionTitles[section].toLowerCase()}`}
        />
      </label>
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
        {section !== "transport" && (
          <select
            aria-label="Filter by planning status"
            value={status}
            onChange={(e) => chooseStatus(e.target.value)}
          >
            <option value="">Any status</option>
            <option value="planned">Scheduled</option>
            <option value="day">Day idea</option>
            <option value="booked">Booked</option>
            <option value="option">Alternative</option>
            <option value="open">Unscheduled</option>
          </select>
        )}
      </div>
      <div className="library-tools">
        <div role="group" aria-label="Library layout">
          <button
            aria-label="List view"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List size={16} />
          </button>
          <button
            aria-label="Card view"
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
          >
            <LayoutGrid size={15} />
          </button>
        </div>
      </div>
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
              <span className="column-subregion">SubRegion</span>
            )}
            <span className="column-category">Category</span>
            {section !== "transport" && <span className="column-status">Status</span>}
            {section === "activity" && (
              <span className="interest-column-label" title="Interest">
                Interest
              </span>
            )}
          </div>
        )}
        {sidebar && (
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
          <details className="activity-submenu">
            <summary>
              Planned <span className="count">{planned.length}</span>
            </summary>
            <div className="activity-submenu-items">
              {planned.map(renderEntry)}
            </div>
          </details>
        )}
        {templates.length > 0 && (
          <details className="activity-submenu">
            <summary>Reusable</summary>
            <div className="activity-submenu-items">
              {templates.map(renderEntry)}
            </div>
          </details>
        )}
        {!sidebar && available.map(renderEntry)}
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
