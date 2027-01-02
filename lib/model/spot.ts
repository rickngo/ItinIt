import { z } from "zod";

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const position = z.object({ latitude, longitude });
export type Position = z.infer<typeof position>;

export const spot = z
  .object({ south: latitude, west: longitude, north: latitude, east: longitude })
  .refine(
    ({ south, west, north, east }) => (south === north ? west === east : south < north && west !== east),
    "A pin is one point, and an area has a width and a height.",
  );
export type Spot = z.infer<typeof spot>;

export const isArea = ({ south, north }: Spot) => south < north;

export const pinAt = ({ latitude, longitude }: Position): Spot => ({
  south: latitude,
  west: longitude,
  north: latitude,
  east: longitude,
});

export const widthOf = ({ west, east }: Spot) => (east < west ? east + 360 : east) - west;

export function centerOf(at: Spot): Position {
  const middle = at.west + widthOf(at) / 2;
  return { latitude: (at.south + at.north) / 2, longitude: middle > 180 ? middle - 360 : middle };
}

export const exactly = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

const kilometersPerDegree = 111;
const widestPlace = 10;

export function isVague(at: Spot) {
  const high = (at.north - at.south) * kilometersPerDegree;
  const wide = widthOf(at) * kilometersPerDegree * Math.cos((centerOf(at).latitude * Math.PI) / 180);
  return Math.max(high, wide) > widestPlace;
}

const coordinates = /^\(?\s*(-?\d{1,2}\.\d+)°?\s*,\s*(-?\d{1,3}\.\d+)°?\s*\)?$/;

export function coordinatesIn(text: string): Spot | undefined {
  const [, latitude, longitude] = coordinates.exec(text.trim()) ?? [];
  const found = position.safeParse({ latitude: Number(latitude), longitude: Number(longitude) });
  return found.success ? pinAt(found.data) : undefined;
}
