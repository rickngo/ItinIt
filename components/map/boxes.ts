import { exactly, type Position, type Spot } from "@/lib/model";
import type { Point } from "./arrange";

export type Box = { left: number; top: number; right: number; bottom: number };
export type Part = "all" | "top left" | "top right" | "bottom left" | "bottom right";
export const corners: Exclude<Part, "all">[] = ["top left", "top right", "bottom right", "bottom left"];

const smallest = 24;

export function boxOf(spot: Spot, place: (position: Position) => Point): Box {
  const { x: left, y: bottom } = place({ latitude: spot.south, longitude: spot.west });
  const { x: right, y: top } = place({ latitude: spot.north, longitude: spot.east });
  return { left, top, right, bottom };
}

export function spotOf({ left, top, right, bottom }: Box, positionAt: (point: Point) => Position): Spot {
  const low = positionAt({ x: left, y: bottom });
  const high = positionAt({ x: right, y: top });
  return {
    south: exactly(low.latitude),
    west: exactly(low.longitude),
    north: exactly(high.latitude),
    east: exactly(high.longitude),
  };
}

export const middleOf = ({ left, top, right, bottom }: Box): Point => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
});

export const around = ({ x, y }: Point, reach: number): Box => ({
  left: x - reach,
  top: y - reach,
  right: x + reach,
  bottom: y + reach,
});

export function dragged(box: Box, part: Part, by: Point): Box {
  if (part === "all")
    return {
      left: box.left + by.x,
      top: box.top + by.y,
      right: box.right + by.x,
      bottom: box.bottom + by.y,
    };
  const next = { ...box };
  if (part.endsWith("left")) next.left = Math.min(box.left + by.x, box.right - smallest);
  else next.right = Math.max(box.right + by.x, box.left + smallest);
  if (part.startsWith("top")) next.top = Math.min(box.top + by.y, box.bottom - smallest);
  else next.bottom = Math.max(box.bottom + by.y, box.top + smallest);
  return next;
}
