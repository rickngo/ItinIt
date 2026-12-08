"use client";
import { useRef, useState } from "react";
import {
  Bookmark,
  Flag,
  FlagTriangleRight,
  FlagOff,
  FlagTriangleLeft,
  List,
  LayoutGrid,
  Palette as PaletteIcon,
  Plus,
  Search,
} from "lucide-react";
import { InterestBadges, InterestButton } from "./ActivityInterest";
import type { ActivityInterest } from "@/lib/cloud";
import { startActivityDrag, endActivityDrag } from "./agendaDrag";
import { itemIcon, subcategories } from "./itemIcons";
import { categoryNames } from "./Forms";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import type { Category, Trip } from "@/lib/model";
export type LibrarySection = "activity" | "hotel" | "transport";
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
  onEdit,
  onAdd,
  disabled,
  full,
  colors,
  onColors,
  onQuickAdd,
  section = "activity",
  interestByActivity,
  viewer,
  onToggleInterest,
  interestDisabled,
  interestError,
}: {
  section?: LibrarySection;
  interestByActivity: Map<string, ActivityInterest[]>;
  viewer: string;
  onToggleInterest: (id: string) => void;
  interestDisabled: boolean;
  interestError?: string;
  trip: Trip;
  onEdit: (id: string) => void;
  onAdd: (kind: Category) => void;
  colors: Palette;
  onColors: () => void;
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
  const [query, search] = useState(""),
    [region, chooseRegion] = useState(""),
    [tag, chooseTag] = useState(""),
    [status, chooseStatus] = useState("");
  const [view, setView] = useState<"list" | "cards">("list");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const noun = section === "transport" ? "transport mode" : section;
  const sectionItems = trip.activities.filter(
    (a) => (a.kind === "food" ? "activity" : a.kind) === section,
  );
  const library = sectionItems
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
          (a.name + " " + regionName + " " + a.address)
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
    .sort((x, y) => Number(x.scheduled) - Number(y.scheduled));
  return (
    <section className={"ideas" + (full ? " full" : "")}>
      <div className="shelf-heading">
        <span className="shelf-symbol">
          <Bookmark size={18} />
        </span>
        <h2>{sectionTitles[section]}</h2>
        <span className="count">{sectionItems.length}</span>
        <button
          disabled={disabled}
          className="icon add-idea"
          aria-label={`Add ${noun} to library`}
          onClick={() => onAdd(section)}
        >
          <Plus size={17} />
        </button>
      </div>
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
      </div>
      <div className="library-tools">
        <button className="color-tool" onClick={onColors}>
          <PaletteIcon size={15} />
          Colors
        </button>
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
            <span className="column-region">Region</span>
            <span className="column-category">Category</span>
            <span className="column-status">Status</span>
            {section === "activity" && (
              <span className="interest-column-label" title="Interest">
                Interest
              </span>
            )}
          </div>
        )}
        {library.map(({ a, scheduled, state, regionName }) => {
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
              className={"idea-card" + (scheduled ? " planned" : "")}
              onClick={() => onEdit(a.id)}
              disabled={disabled}
              draggable={!disabled}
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
                  {section === "activity" && (
                    <InterestBadges people={people} viewer={viewer} />
                  )}
                </strong>
                <small className="compact-meta">
                  {[regionName, categories].filter(Boolean).join(" · ")}
                </small>
              </span>
              {full && view === "list" && (
                <>
                  <span className="column-region">{regionName || "—"}</span>
                  <span className="column-category">{categories}</span>
                </>
              )}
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
            </button>
          );
          if (section !== "activity") return editButton;
          return (
            <div className="interest-row" key={a.id}>
              {editButton}
              <InterestButton
                people={people}
                viewer={viewer}
                name={a.name}
                disabled={interestDisabled}
                onToggle={() => onToggleInterest(a.id)}
              />
            </div>
          );
        })}
        {!library.length && (
          <p className="shelf-caption">
            No matching {sectionTitles[section].toLowerCase()}.
          </p>
        )}
      </div>
      {view === "list" && (
        <form
          className="library-quick-add"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim() || disabled) return;
            setError("");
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
            <Plus size={17} />
          </button>
        </form>
      )}
      {section === "activity" && interestError && (
        <p role="alert" className="error">
          {interestError}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
