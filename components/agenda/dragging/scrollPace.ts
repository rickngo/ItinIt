const longestFrame = 150;

export type ScrollPace = { time: number; remainder: number };
export const startPace = (time: number): ScrollPace => ({ time, remainder: 0 });

/** The whole pixels to scroll in this frame, for a speed in pixels per second. */
export function nextStep(pace: ScrollPace, speed: number, now: number) {
  // A frame can carry a time from just before the scroll began. Never step backward for it.
  const elapsed = Math.max(0, Math.min(now - pace.time, longestFrame));
  const distance = pace.remainder + (speed * elapsed) / 1000;
  const step = Math.trunc(distance);
  pace.time = now;
  pace.remainder = speed ? distance - step : 0;
  return step;
}
