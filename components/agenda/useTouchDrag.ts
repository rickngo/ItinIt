import { type MouseEvent, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import type { AgendaItem } from "@/lib/model";
import { touchTarget } from "./touchTarget";
import type { AgendaDrag } from "./useAgendaDrag";
import type { AgendaPlan } from "./useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";

const holdTime = 380;
/** A finger that moves this far before the hold ends is scrolling. */
const slop = 8;
/** Scrolling starts this close to the top or bottom, once the finger has headed there. */
const scrollZone = 64;
const sideZone = 32;
const headed = 20;
/** How long a plan waits at the side before the next day comes in. */
const turnTime = 850;

type Grab = {
  item: AgendaItem;
  night?: string;
  card: HTMLElement;
  /** Where the finger started, and where it is. */
  from: { x: number; y: number };
  at: { x: number; y: number };
  /** From the card's corner to the finger. */
  offset: { x: number; y: number };
  lifted: boolean;
  moved: boolean;
  /** When the plan reached the side of the calendar. */
  side?: { direction: number; since: number };
};

/** Holding a plan lifts it, and then it follows the finger. A plan let go of shows its edges to resize. */
export function useTouchDrag(
  plan: AgendaPlan,
  { aim, landing, canLand, place, timeAtY }: AgendaDrag,
  { resizeRef }: AgendaResize,
  scrollRef: RefObject<HTMLDivElement | null>,
  /** Brings the next or previous day into view. A list has no days beside each other. */
  page?: (direction: number) => void,
) {
  const { canMove, canResize, guests, items, list, planningStart } = plan;
  const [lifted, setLifted] = useState<string>();
  const [held, hold] = useState<string>();
  const ghost = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const swallow = useRef(false);

  const release = useEffectEvent(() => {
    clearTimeout(timer.current);
    grab.current = null;
    ghost.current?.querySelector(".ag-ghost-card")?.replaceChildren();
    aim(null);
    setLifted(undefined);
  });

  const follow = useEffectEvent((now: number) => {
    const state = grab.current;
    const box = scrollRef.current;
    if (!state?.lifted || !box || !ghost.current) return;
    const { x, y } = state.at;
    const dx = x - state.from.x;
    const dy = y - state.from.y;
    state.moved ||= Math.hypot(dx, dy) > slop;
    const bounds = box.getBoundingClientRect();
    ghost.current.style.transform = `translate(${x - state.offset.x - bounds.left}px, ${y - state.offset.y - bounds.top}px)`;
    if (state.moved) {
      const top = bounds.top + (parseFloat(box.style.scrollPaddingTop) || 0) + scrollZone;
      const bottom = bounds.bottom - scrollZone;
      if (y < top && dy < -headed) box.scrollTop -= Math.min(12, (top - y) / 6);
      if (y > bottom && dy > headed) box.scrollTop += Math.min(12, (y - bottom) / 6);
      const direction =
        x > bounds.right - sideZone && dx > headed ? 1 : x < bounds.left + sideZone && dx < -headed ? -1 : 0;
      if (!direction) state.side = undefined;
      else if (state.side?.direction !== direction) state.side = { direction, since: now };
      else if (now - state.side.since > turnTime) {
        page?.(direction);
        state.side.since = now + 200;
      }
      const target = touchTarget(
        state.item,
        { x: Math.min(Math.max(x, bounds.left + 1), bounds.right - 2), y, offset: state.offset.y },
        { list, planningStart, timeAtY },
      );
      aim(target && canLand(target, state.item) ? target : null);
    }
  });
  useEffect(() => {
    if (!lifted) return;
    let frame = requestAnimationFrame(function step(now) {
      follow(now);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [lifted]);

  const lift = useEffectEvent(() => {
    const state = grab.current;
    const room = ghost.current?.querySelector(".ag-ghost-card");
    if (!state || !room) return;
    const { width, height } = state.card.getBoundingClientRect();
    const copy = state.card.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-ag-entry");
    copy.removeAttribute("data-held");
    Object.assign(copy.style, { inset: "0", width: width + "px", height: height + "px", margin: "0" });
    room.replaceChildren(copy);
    state.lifted = true;
    hold(undefined);
    setLifted(state.item.id);
    navigator.vibrate?.(8);
  });

  const start = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 1) return release();
    const target = event.target as Element;
    const card = target.closest<HTMLElement>("[data-ag-entry]");
    if (!canMove || !card || resizeRef.current || target.closest(".ag-resize, .ag-stay-checkout")) return;
    // A journey over several days moves by its departure.
    if (["middle", "last"].includes(card.dataset.legSegment ?? "")) return;
    const item = items.find((i) => i.id === card.dataset.agEntry);
    if (!item || guests.has(item.id)) return;
    const { clientX: x, clientY: y } = event.touches[0]!;
    const corner = card.getBoundingClientRect();
    clearTimeout(timer.current);
    grab.current = {
      item,
      night: card.closest<HTMLElement>("[data-ag-overnight]")?.dataset.agOvernight,
      card,
      from: { x, y },
      at: { x, y },
      offset: { x: x - corner.left, y: y - corner.top },
      lifted: false,
      moved: false,
    };
    timer.current = setTimeout(() => lift(), holdTime);
  });

  const move = useEffectEvent((event: TouchEvent) => {
    const state = grab.current;
    if (!state) return;
    const { clientX: x, clientY: y } = event.touches[0]!;
    if (state.lifted) {
      event.preventDefault();
      state.at = { x, y };
    } else if (Math.hypot(x - state.from.x, y - state.from.y) > slop) release();
  });

  const end = useEffectEvent((event: TouchEvent) => {
    const state = grab.current;
    if (!state?.lifted) return release();
    // Letting go is no tap on the card.
    event.preventDefault();
    const { item, night, moved } = state;
    const target = moved ? landing() : null;
    release();
    if (target) place(item.id, target, night);
    if (
      canResize &&
      !(item.kind === "visit" && item.departure) &&
      (item.kind === "visit" || item.kind === "block")
    )
      hold(item.id);
  });

  useEffect(() => {
    const box = scrollRef.current!;
    const menu = (event: Event) => {
      if (grab.current) event.preventDefault();
    };
    box.addEventListener("touchstart", start, { passive: true });
    // Only a lifted plan takes the movement. Otherwise the page scrolls as usual.
    box.addEventListener("touchmove", move, { passive: false });
    box.addEventListener("touchend", end, { passive: false });
    box.addEventListener("touchcancel", release);
    box.addEventListener("contextmenu", menu);
    return () => {
      release();
      box.removeEventListener("touchstart", start);
      box.removeEventListener("touchmove", move);
      box.removeEventListener("touchend", end);
      box.removeEventListener("touchcancel", release);
      box.removeEventListener("contextmenu", menu);
    };
  }, [scrollRef]);

  // A tap elsewhere only puts the edges away.
  useEffect(() => {
    if (!held) return;
    function outside(event: PointerEvent) {
      const target = event.target as Element;
      if (target.closest(`[data-ag-entry="${CSS.escape(held!)}"]`)) return;
      swallow.current = !!target.closest(".ag-scroll");
      hold(undefined);
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [held]);

  return {
    lifted,
    held: canResize ? held : undefined,
    ghost,
    /** Notes that a new press began, which is no longer the one that put the edges away. */
    forgetTap: () => {
      if (!held) swallow.current = false;
    },
    swallowTap: (event: MouseEvent) => {
      if (!swallow.current) return false;
      swallow.current = false;
      event.preventDefault();
      event.stopPropagation();
      return true;
    },
  };
}
