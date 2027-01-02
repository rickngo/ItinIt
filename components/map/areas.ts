import { centerOf, exactly, isArea, pinAt, type Position, type Spot, widthOf } from "@/lib/model";

const reach = 70;
const tile = 256;
const aroundTheWorld = (longitude: number) => ((((longitude + 180) % 360) + 360) % 360) - 180;

function rectangle({ latitude, longitude }: Position, high: number, wide: number): Spot {
  return {
    south: exactly(Math.max(-90, latitude - high)),
    west: exactly(aroundTheWorld(longitude - wide)),
    north: exactly(Math.min(90, latitude + high)),
    east: exactly(aroundTheWorld(longitude + wide)),
  };
}

export function widened(center: Position, zoom: number): Spot {
  const wide = Math.min(90, (reach * 360) / (tile * 2 ** zoom));
  return rectangle(center, wide * Math.cos((center.latitude * Math.PI) / 180), wide);
}

export function movedTo(to: Position, spot?: Spot): Spot {
  const pin = pinAt({ latitude: exactly(to.latitude), longitude: exactly(to.longitude) });
  if (!spot || !isArea(spot)) return pin;
  const { latitude } = centerOf(spot);
  return rectangle(to, latitude - spot.south, widthOf(spot) / 2);
}
