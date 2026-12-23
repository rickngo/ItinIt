"use client";

import type { Planner } from "./usePlanner";

/** Whose itinerary is shown, once a trip has several travelers. */
export function ProfileSwitch({ planner }: { planner: Planner }) {
  const {
    agenda,
    compact,
    group,
    identity,
    labels,
    overview,
    profiles,
    review,
    show,
    switchProfile,
    tab,
    travelerId,
  } = planner;
  if (profiles.length < 2) return null;
  return (
    <div className="plan-switch">
      <label className="day-select">
        <select
          aria-label="Viewing itinerary"
          value={overview ? "" : travelerId}
          onChange={(e) => {
            if (e.target.selectedOptions[0]!.hasAttribute("data-overview")) return review("everyone");
            if (e.target.selectedOptions[0]!.hasAttribute("data-manage")) return show({ kind: "travelers" });
            if (overview) agenda.setReview(false);
            switchProfile(e.target.value);
          }}
        >
          {profiles.map((t) => (
            <option key={t.id} value={t.id}>
              {labels.get(t.id) ?? t.name}
              {t.id === identity && (labels.get(t.id) ?? t.name) !== "You" ? " (you)" : ""}
            </option>
          ))}
          {tab === "agenda" && (!compact || overview) && (
            <option value="" data-overview>
              Everyone · Overview
            </option>
          )}
          {!agenda.review && !group.active && (
            <option value="manage" data-manage>
              Manage travelers…
            </option>
          )}
        </select>
      </label>
    </div>
  );
}
