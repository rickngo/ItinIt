"use client";

import type { ReactNode } from "react";
import type { Trip } from "@/lib/model";
import { FitMap } from "./FitMap";
import { MapFrame } from "./MapFrame";
import { NotOnMap } from "./NotOnMap";
import { Pins } from "./Pins";
import type { Pin } from "./pins";
import { useMapOpening } from "./useMapOpening";
import { usePositions } from "./usePositions";

export function TripMap({
  trip,
  pins,
  view,
  held,
  chosen,
  open,
  findPlace,
  children,
}: {
  trip: Trip;
  pins: Pin[];
  view: string;
  held: boolean;
  chosen?: string;
  open: (pin: Pin) => void;
  findPlace: (pin: Pin) => void;
  children?: ReactNode;
}) {
  const opening = useMapOpening("plans", trip.id);
  const allowed = opening.state === "allowed";
  const { located, without, finding, limited, failed, retry } = usePositions(trip, pins, allowed);
  const main = located.filter(({ pin }) => pin.kind !== "idea");
  const inView = (main.length ? main : located).map(({ spot }) => spot);
  return (
    <>
      <MapFrame
        opening={opening}
        finding={finding}
        onMap={
          <>
            <FitMap spots={inView} view={view} finding={finding} held={held} />
            <Pins located={located} chosen={chosen} open={open} />
          </>
        }
      >
        {children}
      </MapFrame>
      {allowed && (limited || failed) && (
        <p className="map-trouble" role="status">
          {limited
            ? "Some places are missing for now. Try again tomorrow."
            : "Some places couldn’t be loaded."}
          {!limited && (
            <button type="button" className="activity-link" onClick={retry}>
              Retry
            </button>
          )}
        </p>
      )}
      {without.length > 0 && <NotOnMap pins={without} open={open} findPlace={findPlace} />}
    </>
  );
}
