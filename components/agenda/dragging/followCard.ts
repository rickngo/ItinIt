import type { AgendaPlan } from "../useAgendaPlan";
import { nextStep, type ScrollPace, startPace } from "./scrollPace";
import { type Lifted, touchTarget } from "./touchTarget";
import type { AgendaDrag } from "./useAgendaDrag";

export const scrollSlop = 8;
const scrollZone = 64;
const topSpeed = 720;
const sideZone = 32;
const headed = 20;
const dayTurnDelay = 850;

export type Grab = {
  what: Lifted;
  night?: string;
  card: HTMLElement;
  from: { x: number; y: number };
  at: { x: number; y: number };
  offset: { x: number; y: number };
  lifted: boolean;
  moved: boolean;
  furthestRight: number;
  pace?: ScrollPace;
  side?: { direction: number; since: number };
};

type Screen = {
  box: HTMLElement;
  now: number;
  page?: (direction: number) => void;
};

/** One frame of a lifted card: scrolls and turns days near the edges, and says where the card would land.
 * Nothing is said, with undefined, until the finger has moved. */
export function followCard(
  state: Grab,
  { box, now, page }: Screen,
  { list, planningStart }: AgendaPlan,
  { canLand, canStart, timeAtY }: Pick<AgendaDrag, "canLand" | "canStart" | "timeAtY">,
) {
  const { x, y } = state.at;
  const { what } = state;
  if (Math.hypot(x - state.from.x, y - state.from.y) > scrollSlop) state.moved = true;
  const bounds = box.getBoundingClientRect();
  if (what.kind !== "plan") {
    if (x < bounds.left) {
      state.from = { x, y };
      state.side = undefined;
      return null;
    }
    state.furthestRight = Math.max(state.furthestRight, x);
  }
  if (!state.moved) return undefined;
  const dy = y - state.from.y;
  const top = bounds.top + (parseFloat(box.style.scrollPaddingTop) || 0) + scrollZone;
  const bottom = bounds.bottom - scrollZone;
  const past = y < top && dy < -headed ? y - top : y > bottom && dy > headed ? y - bottom : 0;
  const pace = state.pace ?? startPace(now);
  state.pace = pace;
  const step = nextStep(pace, Math.max(-topSpeed, Math.min(topSpeed, past * 10)), now);
  if (step) box.scrollTop += step;
  const direction =
    x > bounds.right - sideZone && x - state.from.x > headed
      ? 1
      : x < bounds.left + sideZone && state.furthestRight - x > headed
        ? -1
        : 0;
  if (!direction) state.side = undefined;
  else if (state.side?.direction !== direction) state.side = { direction, since: now };
  else if (now - state.side.since > dayTurnDelay) {
    page?.(direction);
    state.side.since = now + 200;
  }
  const target = touchTarget(
    what,
    { x: Math.min(Math.max(x, bounds.left + 1), bounds.right - 2), y, offset: state.offset.y },
    { list, planningStart, timeAtY },
  );
  const lands =
    target && (what.kind === "transport" ? canStart(target) : canLand(target, what.plan, what.stay));
  return lands ? target : null;
}
