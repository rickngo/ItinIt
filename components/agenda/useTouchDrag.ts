import { type MouseEvent, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { type Lifted, touchTarget } from "./touchTarget";
import type { AgendaDrag } from "./useAgendaDrag";
import type { AgendaPlan } from "./useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";

const holdTime = 380;
const scrollSlop = 8;
const scrollZone = 64;
const sideZone = 32;
const headed = 20;
const dayTurnDelay = 850;

type Grab = {
  what: Lifted;
  night?: string;
  card: HTMLElement;
  from: { x: number; y: number };
  at: { x: number; y: number };
  offset: { x: number; y: number };
  lifted: boolean;
  moved: boolean;
  furthestRight: number;
  side?: { direction: number; since: number };
};

export function useTouchDrag(
  plan: AgendaPlan,
  { aim, landing, isHotel, canLand, canStart, place, start: startDraft, timeAtY }: AgendaDrag,
  { resizeRef }: AgendaResize,
  scrollRef: RefObject<HTMLDivElement | null>,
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
    ghost.current?.hidePopover();
    aim(null);
    setLifted(undefined);
  });

  function carry({ at, offset }: Grab) {
    ghost.current!.style.transform = `translate(${at.x - offset.x}px, ${at.y - offset.y}px)`;
  }

  const follow = useEffectEvent((now: number) => {
    const state = grab.current;
    const box = scrollRef.current;
    if (!state?.lifted || !box || !ghost.current) return;
    const { x, y } = state.at;
    const { what } = state;
    state.moved ||= Math.hypot(x - state.from.x, y - state.from.y) > scrollSlop;
    const bounds = box.getBoundingClientRect();
    carry(state);
    if (what.kind !== "plan") {
      // Over the sidebar it lands nowhere, and the way across says nothing about where it is headed.
      if (x < bounds.left) {
        state.from = { x, y };
        state.side = undefined;
        aim(null);
        return;
      }
      state.furthestRight = Math.max(state.furthestRight, x);
    }
    if (state.moved) {
      const dy = y - state.from.y;
      const top = bounds.top + (parseFloat(box.style.scrollPaddingTop) || 0) + scrollZone;
      const bottom = bounds.bottom - scrollZone;
      if (y < top && dy < -headed) box.scrollTop -= Math.min(12, (top - y) / 6);
      if (y > bottom && dy > headed) box.scrollTop += Math.min(12, (y - bottom) / 6);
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
        target && (what.kind === "journey" ? canStart(target) : canLand(target, what.plan, what.stay));
      aim(lands ? target : null);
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
    copy.removeAttribute("data-journey");
    Object.assign(copy.style, {
      position: "relative",
      inset: "0",
      width: width + "px",
      height: height + "px",
      margin: "0",
    });
    room.replaceChildren(copy);
    carry(state);
    ghost.current!.showPopover();
    state.lifted = true;
    hold(undefined);
    setLifted(state.what.id);
    navigator.vibrate?.(8);
  });

  const start = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 1) return release();
    const target = event.target as Element;
    const saved = target.closest<HTMLElement>("[data-lift]");
    const card = saved ?? target.closest<HTMLElement>("[data-ag-entry]");
    if (!canMove || !card || resizeRef.current || target.closest(".ag-resize, .ag-stay-checkout")) return;
    // A journey over several days moves by its departure.
    if (["middle", "last"].includes(card.dataset.legSegment ?? "")) return;
    const plan = items.find((i) => i.id === card.dataset.agEntry);
    if (!saved && (!plan || guests.has(plan.id))) return;
    const id = saved ? saved.dataset.liftId! : plan!.id;
    const kind = saved ? (saved.dataset.lift as "activity" | "journey") : "plan";
    const stay = kind === "activity" ? isHotel(id) : plan?.kind === "stay";
    const { clientX: x, clientY: y } = event.touches[0]!;
    const corner = card.getBoundingClientRect();
    clearTimeout(timer.current);
    grab.current = {
      what: { id, kind, stay, plan },
      night: card.closest<HTMLElement>("[data-ag-overnight]")?.dataset.agOvernight,
      card,
      from: { x, y },
      at: { x, y },
      offset: { x: x - corner.left, y: y - corner.top },
      lifted: false,
      moved: false,
      furthestRight: x,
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
    } else if (Math.hypot(x - state.from.x, y - state.from.y) > scrollSlop) release();
  });

  const end = useEffectEvent((event: TouchEvent) => {
    const state = grab.current;
    if (!state?.lifted) return release();
    // Letting go is no tap on the card.
    event.preventDefault();
    const { what, night, moved } = state;
    const target = moved ? landing() : null;
    release();
    if (target && what.kind === "journey") startDraft("transport", target, what.id);
    else if (target) place(what.id, target, night);
    if (canResize && what.plan?.kind === "visit" && !what.plan.departure) hold(what.id);
  });

  useEffect(() => {
    const box = scrollRef.current!.closest<HTMLElement>(".itinerary") ?? scrollRef.current!;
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
