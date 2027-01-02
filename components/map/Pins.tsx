"use client";

import { createPortal } from "react-dom";
import { centerOf, isArea } from "@/lib/model";
import { Area } from "./Area";
import { arrange, dayLines } from "./arrange";
import { boxOf } from "./boxes";
import { PinButton } from "./PinButton";
import type { Pin } from "./pins";
import { useMapLayer } from "./useMapLayer";
import type { Located } from "./usePositions";

const ideasNamedFrom = 15;

function areasOf(located: Located[], isChosen: (pin: Pin) => boolean) {
  const shown = located.filter(({ pin, spot }) => isArea(spot) && (pin.kind !== "idea" || isChosen(pin)));
  return [...new Map(shown.map((each) => [each.pin.color + Object.values(each.spot).join(), each])).values()];
}

export function Pins({
  located,
  chosen,
  open,
}: {
  located: Located[];
  chosen?: string;
  open: (pin: Pin) => void;
}) {
  const layer = useMapLayer();
  if (!layer) return null;
  const { container, place, zoom } = layer;
  const isChosen = ({ id, activityId }: Pin) => !!chosen && (chosen === id || chosen === activityId);
  const arranged = arrange(
    located.map(({ pin, spot }) => ({ pin, at: place(centerOf(spot)) })),
    zoom >= ideasNamedFrom,
  );
  return createPortal(
    <>
      <svg className="map-lines" aria-hidden="true">
        {areasOf(located, isChosen).map(({ pin, spot }) => (
          <Area key={pin.id} color={pin.color} box={boxOf(spot, place)} />
        ))}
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
          chosen={isChosen(each.pin)}
          open={() => open(each.pin)}
        />
      ))}
    </>,
    container,
  );
}
