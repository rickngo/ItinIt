import { expect, test } from "vitest";
import { nextStep, startPace } from "@/components/agenda/dragging/scrollPace";

const travel = (frame: number, speed: number) => {
  const pace = startPace(0);
  let moved = 0;
  for (let now = frame; now <= 1200; now += frame) moved += nextStep(pace, speed, now);
  return moved;
};

test("scrolling while dragging covers the same distance at every frame rate", () => {
  for (const speed of [350, -350, 40])
    for (const frame of [8, 16, 40, 100])
      expect(Math.abs(travel(frame, speed) - speed * 1.2)).toBeLessThanOrEqual(1);
});

test("a long pause or a frame from before the start never makes the calendar jump", () => {
  expect(nextStep(startPace(0), 700, 5000)).toBeLessThanOrEqual(105);
  expect(nextStep(startPace(50), 700, 40)).toBe(0);
});
