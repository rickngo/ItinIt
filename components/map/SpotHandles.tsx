"use client";

import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { isArea, type Spot } from "@/lib/model";
import { Area } from "./Area";
import type { Point } from "./arrange";
import { type Box, boxOf, corners, dragged, middleOf, type Part, spotOf } from "./boxes";
import { useMapLayer } from "./useMapLayer";
import { useMoves } from "./useMoves";

const color = "var(--action)";

function Handle({
  className,
  label,
  at,
  begin,
  children,
}: {
  className: string;
  label: string;
  at: Point;
  begin: () => (by: Point) => void;
  children?: ReactNode;
}) {
  const button = useMoves(begin);
  const place = { "--pin": color, "--pin-x": at.x + "px", "--pin-y": at.y + "px" } as CSSProperties;
  return (
    <button ref={button} type="button" className={className} style={place} aria-label={label}>
      {children}
    </button>
  );
}

const cornerAt = (box: Box, part: Part): Point => ({
  x: part.endsWith("left") ? box.left : box.right,
  y: part.startsWith("top") ? box.top : box.bottom,
});

export function SpotHandles({
  spot,
  change,
  mark,
}: {
  spot: Spot;
  change: (spot: Spot) => void;
  mark: ReactNode;
}) {
  const layer = useMapLayer();
  if (!layer) return null;
  const { container, place, positionAt } = layer;
  const box = boxOf(spot, place);
  const area = isArea(spot);
  const move = (part: Part) => () => (by: Point) => change(spotOf(dragged(box, part, by), positionAt));
  return createPortal(
    <>
      {area && (
        <svg className="map-lines" aria-hidden="true">
          <Area box={box} color={color} />
        </svg>
      )}
      <Handle
        className="map-pin map-handle"
        label={area ? "Move area" : "Move pin"}
        at={middleOf(box)}
        begin={move("all")}
      >
        <span className="map-pin-mark">{mark}</span>
      </Handle>
      {area &&
        corners.map((part) => (
          <Handle
            key={part}
            className="map-corner map-handle"
            label={`Resize from the ${part}`}
            at={cornerAt(box, part)}
            begin={move(part)}
          />
        ))}
    </>,
    container,
  );
}
