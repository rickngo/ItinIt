const longestFrame = 150;

export type ScrollPace = { time: number; remainder: number };
export const startPace = (time: number): ScrollPace => ({ time, remainder: 0 });

export function nextStep(pace: ScrollPace, speed: number, now: number) {
  // Outside: A browser can give a frame a time from just before the scroll began.
  const elapsed = Math.max(0, Math.min(now - pace.time, longestFrame));
  const distance = pace.remainder + (speed * elapsed) / 1000;
  const step = Math.trunc(distance);
  pace.time = now;
  pace.remainder = speed ? distance - step : 0;
  return step;
}
