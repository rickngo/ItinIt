"use client";

import { type CSSProperties, type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, CircleDot, MapPinPlus, Search } from "lucide-react";
import {
  type AgendaItem,
  formatDate,
  reusableActivities,
  type SavedActivity,
  savedActivities,
  type Trip,
} from "@/lib/model";
import { categoryColor, colorStyle } from "../ui/CategoryColors";
import { ItemIcon } from "../ui/ItemIcon";
import { clockLabel, minuteTime } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

type Group = { name: string; activities: SavedActivity[] };

/** Saved activities by region. Regions near the free time come first, reusable activities last. */
export function choiceGroups(trip: Trip, query: string, nearby: string[], placed: Set<string>): Group[] {
  const reusable = reusableActivities(trip);
  const isReusable = new Set(reusable.map((a) => a.id));
  const text = query.trim().toLowerCase();
  const regions = new Map(trip.regions.map((r) => [r.id, r.name]));
  const region = (a: SavedActivity) => regions.get(a.regionId ?? "") ?? "";
  const matches = (a: SavedActivity) =>
    [a.name, region(a), a.subRegion].join(" ").toLowerCase().includes(text);
  const byRegion = new Map<string, SavedActivity[]>();
  for (const a of savedActivities(trip)) {
    if (!["activity", "food"].includes(a.kind) || isReusable.has(a.id) || !matches(a)) continue;
    byRegion.set(region(a), [...(byRegion.get(region(a)) ?? []), a]);
  }
  const near = (name: string) => (nearby.includes(name) ? nearby.indexOf(name) : nearby.length);
  const groups = [...byRegion]
    .sort(([a], [b]) => Number(!a) - Number(!b) || near(a) - near(b) || a.localeCompare(b))
    .map(([name, activities]) => ({
      name: name || "No region",
      activities: activities.sort(
        (a, b) => Number(placed.has(a.id)) - Number(placed.has(b.id)) || a.name.localeCompare(b.name),
      ),
    }));
  const always = reusable.filter(matches);
  return always.length ? [...groups, { name: "Reusable", activities: always }] : groups;
}

/** Saved activities to plan on a day, at a time or as Anytime, with a way to make a new one. */
export function ActivityChoices({
  agenda: { colors, items, onAdd, onMove, onQuick, trip },
  day,
  minute,
  near = [],
  anchor,
  onClose,
}: {
  agenda: AgendaState;
  day: string;
  /** Without one, the activity goes to Anytime. */
  minute?: number;
  /** The plans on either side. Their regions come before the day's other regions. */
  near?: (AgendaItem | undefined)[];
  /** The CSS anchor name of what was pressed. */
  anchor: string;
  onClose: () => void;
}) {
  const [query, search] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const time = minute === undefined ? undefined : minuteTime(minute);
  const nearby = [...near, ...items.filter((item) => item.date === day)].flatMap((item) =>
    item && "region" in item && item.region ? [item.region] : [],
  );
  const placed = new Set([
    ...trip.dayIdeas.map((idea) => idea.activityId),
    ...trip.visits.flatMap(({ plan }) =>
      plan.kind === "activity" ? [plan.activityId] : plan.candidateActivityIds,
    ),
  ]);
  const groups = choiceGroups(trip, query, nearby, placed);
  const name = query.trim();
  function quick() {
    onClose();
    onQuick?.(day, time, name || undefined);
  }
  function plan(id: string) {
    onClose();
    // The new card is already in view, so the calendar stays where it is.
    void onMove?.(id, day, time, undefined, "drag");
  }
  useLayoutEffect(() => {
    panel.current?.showPopover();
    panel.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("input, button")];
    stops[stops.indexOf(document.activeElement as HTMLElement) + step]?.focus();
  }
  return (
    <div
      ref={panel}
      popover="auto"
      className="view-menu activity-choices"
      style={{ "--menu-anchor": anchor } as CSSProperties}
      role="group"
      aria-label={`Choose activity for ${formatDate(day)}${minute === undefined ? "" : " at " + clockLabel(minute)}`}
      onKeyDown={move}
      onToggle={(event) => event.newState === "closed" && onClose()}
    >
      <label className="search-input">
        <Search size={16} aria-hidden="true" />
        <input
          aria-label="Search saved activities"
          placeholder="Search activities"
          value={query}
          onChange={(event) => search(event.target.value)}
          onKeyDown={(event) => {
            const first = groups[0]?.activities[0];
            if (event.key !== "Enter" || !name) return;
            if (first) plan(first.id);
            else quick();
          }}
        />
      </label>
      <div className="activity-choice-list">
        {groups.map((group) => (
          <section key={group.name} aria-label={group.name}>
            <h3>{group.name}</h3>
            {group.activities.map((a) => (
              <button key={a.id} type="button" onClick={() => plan(a.id)}>
                <span
                  className="category-icon library-swatch"
                  style={colorStyle(categoryColor(a.kind, colors))}
                >
                  <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />
                </span>
                <span>{a.name}</span>
                {placed.has(a.id) && (
                  <CalendarDays size={14} role="img" aria-label="Planned" data-hint="Planned" />
                )}
              </button>
            ))}
          </section>
        ))}
        {!groups.length && <p className="shelf-caption">No matching activities.</p>}
      </div>
      <div className="activity-choice-new">
        <button type="button" aria-label={name ? undefined : "Quick item"} onClick={quick}>
          <CircleDot size={16} />
          <span>{name ? `Add “${name}”` : "Quick item"}</span>
          <small>Itinerary only</small>
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onAdd?.(day, time);
          }}
        >
          <MapPinPlus size={16} />
          <span>New activity</span>
        </button>
      </div>
    </div>
  );
}
