"use client";

import { Users } from "lucide-react";
import type { Planner } from "./usePlanner";

/** Whose itinerary is shown, with the way to manage travelers. */
export function ProfileSwitch({ planner }: { planner: Planner }) {
  const {
    agenda,
    compact,
    disabled,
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
  return (
    <div className="plan-switch">
      {profiles.length > 1 && (
        <label className="day-select">
          <select
            aria-label="Viewing itinerary"
            value={overview ? "" : travelerId}
            onChange={(e) => {
              if (e.target.selectedOptions[0]!.hasAttribute("data-overview")) return review("everyone");
              if (e.target.selectedOptions[0]!.hasAttribute("data-manage"))
                return show({ kind: "travelers" });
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
      )}
      {(tab !== "agenda" || !agenda.review) && (
        <button
          type="button"
          className="icon"
          aria-label="Manage travelers"
          data-hint="Manage travelers"
          disabled={disabled || group.active}
          onClick={() => show({ kind: "travelers" })}
        >
          <Users size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
