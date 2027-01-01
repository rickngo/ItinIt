import { type MouseEvent, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { useOutsidePress } from "../../ui/hooks/useListener";
import { useTimer } from "../../ui/hooks/useTimer";
import { copyCard, separatePlansCard } from "./cardCopy";
import { nextStep, type ScrollPace, startPace } from "./scrollPace";
import { type Lifted, touchTarget } from "./touchTarget";
import { type AgendaDrag, isSeparatePlans } from "./useAgendaDrag";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { firstOf, sure } from "@/lib/sure";

const holdTime = 380;
const scrollSlop = 8;
const scrollZone = 64;
const topSpeed = 720;
const sideZone = 32;
const headed = 20;
const dayTurnDelay = 850;

/* eslint-disable no-restricted-globals -- The page scrolls a little in each frame while a finger is held near the edge. */
function eachFrame(draw: (now: number) => void) {
  let frame = requestAnimationFrame(function step(now) {
    draw(now);
    frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}
/* eslint-enable no-restricted-globals */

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
  pace?: ScrollPace;
  side?: { direction: number; since: number };
};

export function useTouchDrag(
  plan: AgendaPlan,
  {
    aim,
    landing,
    isPlaceToStay,
    canLand,
    canStart,
    place,
    start: startDraft,
    timeAtY,
  }: Omit<AgendaDrag, "dropTarget">,
  { resizeRef }: AgendaResize,
  scrollRef: RefObject<HTMLDivElement | null>,
  page?: (direction: number) => void,
) {
  const { canMove, canResize, guests, items, list, planningStart, trip } = plan;
  const [lifted, setLifted] = useState<string>();
  const [held, hold] = useState<string>();
  const ghost = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const holding = useTimer();
  const swallow = useRef(false);

  const release = useEffectEvent(() => {
    holding.stop();
    grab.current = null;
    ghost.current?.querySelector(".ag-ghost-card")?.replaceChildren();
    ghost.current?.hidePopover();
    aim(null);
    setLifted(undefined);
  });

  function carry({ at, offset }: Grab) {
    sure(ghost.current).style.transform = `translate(${at.x - offset.x}px, ${at.y - offset.y}px)`;
  }

  const follow = useEffectEvent((now: number) => {
    const state = grab.current;
    const box = scrollRef.current;
    if (!state?.lifted || !box || !ghost.current) return;
    const { x, y } = state.at;
    const { what } = state;
    if (Math.hypot(x - state.from.x, y - state.from.y) > scrollSlop) state.moved = true;
    const bounds = box.getBoundingClientRect();
    carry(state);
    if (what.kind !== "plan") {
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
      aim(lands ? target : null);
    }
  });
  useEffect(() => {
    if (!lifted) return;
    return eachFrame((now) => follow(now));
  }, [lifted]);

  const lift = useEffectEvent(() => {
    const state = grab.current;
    const room = ghost.current?.querySelector(".ag-ghost-card");
    if (!state || !room) return;
    room.replaceChildren(copyCard(state.card));
    carry(state);
    sure(ghost.current).showPopover();
    state.lifted = true;
    hold(undefined);
    setLifted(state.what.id);
    if ("vibrate" in navigator) navigator.vibrate(8);
  });

  const start = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 1) return release();
    const target = event.target as Element;
    const saved = target.closest<HTMLElement>("[data-lift]");
    const free = target.closest<HTMLElement>("[data-separate-plans]")?.dataset.separatePlans;
    const card =
      saved ??
      target.closest<HTMLElement>("[data-ag-entry]") ??
      (free ? separatePlansCard(target, free) : undefined);
    if (!canMove || !card || resizeRef.current || target.closest(".ag-resize, .ag-stay-checkout")) return;
    if (["middle", "last"].includes(card.dataset.legSegment ?? "")) return;
    const plan = [...items, ...trip.separatePlans].find((row) => row.id === card.dataset.agEntry);
    if (!saved && (!plan || guests.has(plan.id))) return;
    const id = saved ? sure(saved.dataset.liftId) : sure(plan).id;
    const kind = saved ? (saved.dataset.lift as "activity" | "transport") : "plan";
    const stay =
      kind === "activity" ? isPlaceToStay(id) : !!plan && !isSeparatePlans(plan) && plan.kind === "stay";
    const { clientX: x, clientY: y } = firstOf(event.touches);
    const corner = card.getBoundingClientRect();
    holding.stop();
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
    holding.start(() => lift(), holdTime);
  });

  const move = useEffectEvent((event: TouchEvent) => {
    const state = grab.current;
    if (!state) return;
    const { clientX: x, clientY: y } = firstOf(event.touches);
    if (state.lifted) {
      event.preventDefault();
      state.at = { x, y };
    } else if (Math.hypot(x - state.from.x, y - state.from.y) > scrollSlop) release();
  });

  const end = useEffectEvent((event: TouchEvent) => {
    const state = grab.current;
    if (!state?.lifted) return release();
    event.preventDefault();
    const { what, night, moved } = state;
    const target = moved ? landing() : null;
    release();
    if (target && what.kind === "transport") startDraft("transport", target, what.id);
    else if (target) place(what.id, target, night);
    const { plan } = what;
    if (canResize && plan && (isSeparatePlans(plan) || plan.kind === "visit")) hold(what.id);
  });

  useEffect(() => {
    const box = sure(scrollRef.current).closest<HTMLElement>(".itinerary") ?? sure(scrollRef.current);
    const menu = (event: Event) => {
      if (grab.current) event.preventDefault();
    };
    box.addEventListener("touchstart", start, { passive: true });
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

  useOutsidePress(
    (target) => !!target.closest(`[data-ag-entry="${CSS.escape(held ?? "")}"]`),
    (target) => {
      swallow.current = !!target.closest(".ag-scroll");
      hold(undefined);
    },
    { active: !!held, capture: true },
  );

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
