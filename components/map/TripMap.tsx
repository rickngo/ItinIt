"use client";

import { APILoadingStatus, APIProvider, Map, useApiLoadingStatus, useMap } from "@vis.gl/react-google-maps";
import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { mapKey } from "@/lib/map/key";
import type { Trip } from "@/lib/model";
import { landOf, type MapLook, mapStyles } from "./mapStyles";
import { MapNotice } from "./MapNotice";
import { NotOnMap } from "./NotOnMap";
import { Pins } from "./Pins";
import type { Pin } from "./pins";
import { useFit } from "./useFit";
import { useMapOpening } from "./useMapOpening";
import { type Located, usePositions } from "./usePositions";

const world = { lat: 20, lng: 10 };

function ZoomButtons() {
  const map = useMap();
  const zoom = (by: number) => map?.setZoom((map.getZoom() ?? 0) + by);
  return (
    <div className="map-zoom">
      <button type="button" aria-label="Zoom in" data-hint="Zoom in" onClick={() => zoom(1)}>
        <Plus size={16} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Zoom out" data-hint="Zoom out" onClick={() => zoom(-1)}>
        <Minus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

type Shown = {
  located: Located[];
  view: string;
  held: boolean;
  look: MapLook;
  chosen?: string;
  open: (pin: Pin) => void;
};

function GoogleMap({ located, view, held, look, chosen, open }: Shown) {
  const status = useApiLoadingStatus();
  useFit(located, view, held);
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE)
    return <MapNotice>The map can’t be reached right now.</MapNotice>;
  return (
    <>
      <Map
        reuseMaps
        className="google-map"
        defaultCenter={world}
        defaultZoom={2}
        styles={mapStyles(look)}
        backgroundColor={landOf(look)}
        disableDefaultUI
        clickableIcons={false}
        gestureHandling="greedy"
      >
        <Pins located={located} chosen={chosen} open={open} />
      </Map>
      <ZoomButtons />
    </>
  );
}

export function TripMap({
  trip,
  pins,
  findPlace,
  children,
  ...shown
}: Omit<Shown, "located"> & {
  trip: Trip;
  pins: Pin[];
  findPlace: (pin: Pin) => void;
  children?: ReactNode;
}) {
  const opening = useMapOpening();
  const { located, without, finding, limited, failed, retry } = usePositions(
    trip,
    pins,
    opening.state === "allowed",
  );
  const stopped = opening.state === "limited";
  return (
    <>
      <section
        className="trip-map"
        aria-label="Map"
        style={{ background: landOf(shown.look) }}
        aria-busy={opening.state === "waiting" || finding}
      >
        {opening.state === "allowed" && (
          <APIProvider apiKey={mapKey} language="en">
            <GoogleMap {...shown} located={located} />
          </APIProvider>
        )}
        {stopped && <MapNotice>The map’s limit for today is reached. It’s back tomorrow.</MapNotice>}
        {opening.state === "failed" && (
          <MapNotice retry={opening.retry}>The map can’t be reached right now.</MapNotice>
        )}
        {children}
      </section>
      {opening.state === "allowed" && (limited || failed) && (
        <p className="map-trouble" role="status">
          {limited ? "Some places are missing until tomorrow." : "Some places couldn’t be loaded."}
          {!limited && (
            <button type="button" className="activity-link" onClick={retry}>
              Retry
            </button>
          )}
        </p>
      )}
      {without.length > 0 && <NotOnMap pins={without} open={shown.open} findPlace={findPlace} />}
    </>
  );
}
