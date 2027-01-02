"use client";

import { createPortal } from "react-dom";
import { arrange, dayLines } from "./arrange";
import { PinButton } from "./PinButton";
import type { Pin } from "./pins";
import { usePinLayer } from "./usePinLayer";
import type { Located } from "./usePositions";

const ideasNamedFrom = 15;

export function Pins({
  located,
  chosen,
  open,
}: {
  located: Located[];
  chosen?: string;
  open: (pin: Pin) => void;
}) {
  const { container, points, zoom } = usePinLayer(located);
  if (!container) return null;
  const shown = located.flatMap(({ pin }) => {
    const at = points.get(pin.id);
    return at ? [{ pin, at }] : [];
  });
  const arranged = arrange(shown, zoom >= ideasNamedFrom);
  return createPortal(
    <>
      <svg className="map-lines" aria-hidden="true">
        {dayLines(arranged).map(({ day, color, points }) => (
          <g key={day}>
            <polyline className="map-line-edge" points={points} />
            <polyline points={points} stroke={color} />
          </g>
        ))}
        {arranged.map(
          ({ pin, at, true: spot }) =>
            Math.hypot(at.x - spot.x, at.y - spot.y) > 12 && (
              <g key={pin.id} style={{ color: pin.color }}>
                <line x1={at.x} y1={at.y} x2={spot.x} y2={spot.y} />
                <circle cx={spot.x} cy={spot.y} r={2.5} />
              </g>
            ),
        )}
      </svg>
      {arranged.map((each) => (
        <PinButton
          key={each.pin.id}
          arranged={each}
          chosen={chosen === each.pin.id || chosen === each.pin.activityId}
          open={() => open(each.pin)}
        />
      ))}
    </>,
    container,
  );
}
