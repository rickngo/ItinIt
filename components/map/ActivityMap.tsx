"use client";

import type { ActivityId, Trip } from "@/lib/model";
import type { ActivityRow } from "../library/activityRows";
import type { Palette } from "../ui/marks/CategoryColors";
import { activityPins, type Pin } from "./pins";
import { TripMap } from "./TripMap";

export type ActivityMapProps = {
  trip: Trip;
  rows: ActivityRow[];
  colors: Palette;
  selected?: string;
  details: (id: ActivityId) => void;
  findPlace: (id: ActivityId) => void;
};

export function ActivityMap({ trip, rows, colors, selected, details, findPlace }: ActivityMapProps) {
  const act = (open: (id: ActivityId) => void) => (pin: Pin) => pin.activityId && open(pin.activityId);
  return (
    <div className="activity-map">
      <TripMap
        trip={trip}
        pins={activityPins(trip, rows, colors)}
        view={rows.map(({ a }) => a.id).join()}
        held={!!selected}
        chosen={selected}
        open={act(details)}
        findPlace={act(findPlace)}
      >
        <div className="map-key" aria-hidden="true">
          <span data-kind="planned">Planned</span>
          <span data-kind="unplanned">Unplanned</span>
        </div>
        {!rows.length && <p className="map-empty">No matching activities.</p>}
      </TripMap>
    </div>
  );
}
