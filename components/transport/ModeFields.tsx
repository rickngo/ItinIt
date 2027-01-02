"use client";

import { useState } from "react";
import type { Mode, SavedMode } from "@/lib/model";
import { isWebsite } from "@/lib/website";
import { changeMode } from "./changeMode";
import ModeDialog from "./ModeDialog";
import { modeChoices, modeKey, train } from "./transportDraft";
import type { LegEditing, ModeEditing } from "./useLegDraft";

export const serviceLabels: Record<string, string> = {
  Train: "Train number",
  Flight: "Flight number",
  Bus: "Bus number",
  Ferry: "Ferry operator",
  Taxi: "Taxi company",
  Car: "Rental company",
  Cycling: "Bike rental",
};

export function ModeField({ draft, manage }: { draft: LegEditing; manage: (mode?: SavedMode) => void }) {
  const { leg, trip, check, change } = draft;
  const { presets, custom } = modeChoices(trip);
  const options = (list: Mode[]) =>
    list.map((m) => (
      <option key={modeKey(m)} value={modeKey(m)}>
        {m.name}
      </option>
    ));
  const own = trip.modes.find((m) => m.id === leg.mode.id);
  return (
    <>
      <label>
        Mode
        <select
          value={modeKey(leg.mode)}
          onChange={(e) => {
            const mode = [...presets, ...custom].find((m) => modeKey(m) === e.target.value);
            if (!mode) return manage();
            change((now) => changeMode(now, mode, { trip, time: check.time }));
          }}
        >
          <optgroup label="Transport presets">{options(presets)}</optgroup>
          {!!custom.length && <optgroup label="Custom modes">{options(custom)}</optgroup>}
          <option value="new">New custom mode…</option>
        </select>
      </label>
      {own && (
        <div className="mode-line">
          <button type="button" className="activity-link" onClick={() => manage(own)}>
            Edit mode
          </button>
          {leg.mode.notes && <small>{leg.mode.notes}</small>}
          {isWebsite(leg.mode.website) && (
            <a href={leg.mode.website} target="_blank" rel="noreferrer">
              Website
            </a>
          )}
        </div>
      )}
    </>
  );
}

export function useModeDialog(draft: LegEditing & ModeEditing) {
  const [managing, manage] = useState<{ mode?: SavedMode }>();
  return {
    manage: (mode?: SavedMode) => manage({ mode }),
    dialog: managing && (
      <ModeDialog
        mode={managing.mode}
        trip={draft.trip}
        close={() => manage(undefined)}
        save={async (mode, remove) => {
          await draft.saveMode(mode, remove, remove ? train : { ...mode, name: mode.name.trim() });
        }}
      />
    ),
  };
}
