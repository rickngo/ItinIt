"use client";

import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import type { Pin } from "./pins";

export function NotOnMap({
  pins,
  open,
  findPlace,
}: {
  pins: Pin[];
  open: (pin: Pin) => void;
  findPlace: (pin: Pin) => void;
}) {
  return (
    <details className="map-missing">
      <summary>
        <ChevronRight size={16} aria-hidden="true" />
        Not on the map · {pins.length}
      </summary>
      <ul>
        {pins.map((pin) => (
          <li key={pin.id}>
            {pin.number !== undefined && (
              <span className="stop-number" style={{ "--pin": pin.color } as CSSProperties}>
                {pin.number}
              </span>
            )}
            <button type="button" className="map-missing-name" onClick={() => open(pin)}>
              {pin.name}
            </button>
            {pin.activityId && (
              <button
                type="button"
                className="activity-link"
                aria-label={"Find place for " + pin.name}
                onClick={() => findPlace(pin)}
              >
                Find place
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
