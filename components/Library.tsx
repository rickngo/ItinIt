"use client";
import { useState } from "react";
import {
  Bookmark,
  Compass,
  BedDouble,
  Utensils,
  TrainFront,
  GripVertical,
  Plus,
  Search,
} from "lucide-react";
import { categoryNames } from "./Forms";
import type { Trip } from "@/lib/model";
const icons = {
  activity: Compass,
  food: Utensils,
  hotel: BedDouble,
  transport: TrainFront,
};
export default function Library({
  trip,
  onEdit,
  onAdd,
  disabled,
  full,
}: {
  trip: Trip;
  onEdit: (id: string) => void;
  onAdd: () => void;
  disabled: boolean;
  full?: boolean;
}) {
  const [query, search] = useState(""),
    [region, chooseRegion] = useState(""),
    [tag, chooseTag] = useState(""),
    [status, chooseStatus] = useState("");
  const library = trip.activities
    .map((a) => {
      const count =
        trip.visits.filter((v) =>
          v.plan.kind === "activity"
            ? v.plan.activityId === a.id
            : v.plan.primaryActivityId === a.id,
        ).length + trip.stays.filter((s) => s.activityId === a.id).length;
      const idea = trip.dayIdeas.some((i) => i.activityId === a.id);
      return {
        a,
        count,
        idea,
        regionName: trip.regions.find((r) => r.id === a.regionId)?.name || "",
      };
    })
    .filter(
      ({ a, regionName, count, idea }) =>
        (!query ||
          (a.name + " " + regionName + " " + a.address)
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (!region || a.regionId === region) &&
        (!tag || a.kind === tag || a.categoryIds.includes(tag)) &&
        (!status ||
          (status === "planned"
            ? count > 0
            : status === "day"
              ? idea
              : count === 0 && !idea)),
    )
    .sort((x, y) => Number(x.count > 0) - Number(y.count > 0));
  return (
    <section className={"ideas" + (full ? " full" : "")}>
      <div className="shelf-heading">
        <span className="shelf-symbol">
          <Bookmark size={18} />
        </span>
        <h2>Activity library</h2>
        <span className="count">{trip.activities.length}</span>
        <button
          disabled={disabled}
          className="icon add-idea"
          aria-label="Add activity to library"
          onClick={onAdd}
        >
          <Plus size={17} />
        </button>
      </div>
      <p className="shelf-caption">Drag an activity onto your agenda.</p>
      <label className="search-input">
        <Search size={15} />
        <input
          aria-label="Search activities"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Find an activity"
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
          {Object.entries(categoryNames).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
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
          <option value="open">Unscheduled</option>
        </select>
      </div>
      <div className="idea-list">
        {library.map(({ a, count, idea, regionName }) => {
          const Icon = icons[a.kind];
          return (
            <button
              key={a.id}
              className={"idea-card" + (count ? " planned" : "")}
              onClick={() => onEdit(a.id)}
              disabled={disabled}
              draggable={!disabled}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", a.id);
                e.dataTransfer.setData("application/x-itinit-activity", a.id);
                e.dataTransfer.effectAllowed = "copyMove";
              }}
            >
              <span className={"category-icon " + a.kind}>
                <Icon size={17} />
              </span>
              <span>
                <strong>{a.name}</strong>
                <small>
                  {[
                    regionName || categoryNames[a.kind],
                    count ? "Planned ×" + count : idea ? "Day idea" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <GripVertical size={14} className="grip" />
            </button>
          );
        })}
        {!library.length && <p>No matching activities.</p>}
      </div>
      <button className="outline-new" disabled={disabled} onClick={onAdd}>
        <Plus size={15} />
        Save an activity
      </button>
    </section>
  );
}
