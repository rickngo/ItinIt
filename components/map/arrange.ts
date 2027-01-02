import type { Pin } from "./pins";

export type Point = { x: number; y: number };
export type Arranged = { pin: Pin; at: Point; true: Point; label?: Point & { width: number } };
type Box = { left: number; top: number; right: number; bottom: number };

const quiet = (pin: Pin) => pin.kind === "idea";
const reach = (pin: Pin) => (quiet(pin) ? 13 : 15);
const rounds = 14;
const labelHeight = 18;
const widestLabel = 170;

function labelWidth(name: string) {
  const wide = [...name].filter((letter) => letter > "\u2e80").length;
  return Math.min(widestLabel, Math.ceil((name.length - wide) * 6.8 + wide * 12.5) + 4);
}

function spread(points: { pin: Pin; at: Point }[]) {
  const placed = points.map(({ pin, at }) => ({ pin, at: { ...at } }));
  for (let round = 0; round < rounds; round++)
    for (const [i, a] of placed.entries())
      for (const b of placed.slice(i + 1)) {
        const need = reach(a.pin) + reach(b.pin);
        let dx = b.at.x - a.at.x;
        let dy = b.at.y - a.at.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= need) continue;
        if (distance < 0.01) [dx, dy, distance] = [1, 0.3, 1.05];
        const push = (need - distance) / 2 / distance;
        a.at.x -= dx * push;
        a.at.y -= dy * push;
        b.at.x += dx * push;
        b.at.y += dy * push;
      }
  return placed;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const around = ({ x, y }: Point, size: number): Box => ({
  left: x - size,
  top: y - size,
  right: x + size,
  bottom: y + size,
});
const importance = ({ kind }: Pin) => (kind === "idea" ? 0 : kind === "stay" ? 1 : 2);

export function arrange(points: { pin: Pin; at: Point }[], ideasNamed: boolean): Arranged[] {
  const placed = spread(points);
  const taken = placed.map(({ pin, at }) => around(at, reach(pin)));
  const labels = new Map<Pin["id"], Point & { width: number }>();
  for (const { pin, at } of placed.toSorted((a, b) => importance(b.pin) - importance(a.pin))) {
    if (quiet(pin) && !ideasNamed) continue;
    const width = labelWidth(pin.name);
    const gap = reach(pin) + 3;
    const spots = [
      { x: at.x + gap, y: at.y - 9 },
      { x: at.x - gap - width, y: at.y - 9 },
      { x: at.x - width / 2, y: at.y + gap - 2 },
      { x: at.x - width / 2, y: at.y - gap - labelHeight + 1 },
    ];
    const box = ({ x, y }: Point) => ({
      left: x - 2,
      top: y,
      right: x + width + 2,
      bottom: y + labelHeight,
    });
    const free = spots.find((spot) => !taken.some((other) => overlaps(box(spot), other)));
    if (!free) continue;
    taken.push(box(free));
    labels.set(pin.id, { ...free, width });
  }
  return placed.map(({ pin, at }, i) => ({
    pin,
    at,
    true: points[i]?.at ?? at,
    label: labels.get(pin.id),
  }));
}

export function dayLines(arranged: Arranged[]) {
  const stops = arranged.filter(({ pin }) => pin.kind === "stop");
  return [...Map.groupBy(stops, ({ pin }) => pin.day)].flatMap(([day, along]) =>
    along.length > 1
      ? { day, color: along[0]?.pin.color, points: along.map(({ at }) => `${at.x},${at.y}`).join(" ") }
      : [],
  );
}
