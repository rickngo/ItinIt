"use client";

import { useMap } from "@vis.gl/react-google-maps";
import { type ReactNode, useState } from "react";
import { centerOf, isArea, pinAt, type Spot, type Trip } from "@/lib/model";
import { Dialog } from "../ui/windows/Dialog";
import { movedTo, widened } from "./areas";
import { FitMap } from "./FitMap";
import type { Lookups } from "./lookups";
import { MapFrame } from "./MapFrame";
import { SpotHandles } from "./SpotHandles";
import { useMapOpening } from "./useMapOpening";
import { useSpots } from "./useSpots";

function ShapeToggle({ spot, change }: { spot: Spot; change: (spot: Spot) => void }) {
  const map = useMap();
  const area = isArea(spot);
  return (
    <div className="toggle map-shape" role="group" aria-label="Shape">
      <button type="button" aria-pressed={!area} onClick={() => area && change(pinAt(centerOf(spot)))}>
        Pin
      </button>
      <button
        type="button"
        aria-pressed={area}
        onClick={() => !area && change(widened(centerOf(spot), map?.getZoom() ?? 0))}
      >
        Area
      </button>
    </div>
  );
}

export function EditOnMap({
  trip,
  place,
  near,
  mark,
  save,
  reset,
  close,
}: {
  trip: Trip;
  place: Lookups;
  near: string[];
  mark: ReactNode;
  save: (spot: Spot) => void;
  reset?: { label: string; run: () => void };
  close: () => void;
}) {
  const opening = useMapOpening("editing", trip.id);
  const allowed = opening.state === "allowed";
  const known = useSpots(trip, [place], allowed);
  const around = { near: true, wanted: near.map((words) => ({ words })) };
  const surroundings = useSpots(trip, known.spots[0] === null ? [around] : [], allowed);
  const [edited, setEdited] = useState<Spot>();
  const start = known.spots[0] ?? surroundings.spots[0];
  const spot = edited ?? known.spots[0] ?? (start ? pinAt(centerOf(start)) : undefined);
  return (
    <Dialog title="Edit on map" onClose={close}>
      <div className="form spot-editor">
        <MapFrame
          opening={opening}
          finding={known.finding || surroundings.finding}
          press={({ detail: { latLng } }) => {
            if (latLng) setEdited(movedTo({ latitude: latLng.lat, longitude: latLng.lng }, spot));
          }}
          controls={spot && <ShapeToggle spot={spot} change={setEdited} />}
          onMap={
            <>
              <FitMap spots={start ? [start] : []} view="" finding={false} />
              {spot && <SpotHandles spot={spot} change={setEdited} mark={mark} />}
            </>
          }
        />
        <p>
          {spot && isArea(spot)
            ? "Drag the middle to move it, or a corner to resize it."
            : "Drag the pin or press the map."}
        </p>
        <footer>
          {reset && (
            <button type="button" className="outline-new footer-leading" onClick={reset.run}>
              {reset.label}
            </button>
          )}
          <button type="button" className="primary" disabled={!edited} onClick={() => edited && save(edited)}>
            Save
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
