import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { useFrames } from "../../ui/hooks/useFrames";
import { useTimer } from "../../ui/hooks/useTimer";
import { copyCard } from "./cardCopy";
import { followCard, type Grab, scrollSlop } from "./followCard";
import { grabCard } from "./grabCard";
import { useHeldCard } from "./useHeldCard";
import { isSeparatePlans } from "./landing";
import type { AgendaDrag } from "./useAgendaDrag";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";
import { firstOf, sure } from "@/lib/sure";

const holdTime = 380;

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
  const { canMove, canResize } = plan;
  const [lifted, setLifted] = useState<string>();
  const { held, hold, forgetTap, swallowTap } = useHeldCard();
  const ghost = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const holding = useTimer();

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

  useFrames(!!lifted, (now) => {
    const state = grab.current;
    const box = scrollRef.current;
    if (!state?.lifted || !box || !ghost.current) return;
    carry(state);
    const target = followCard(state, { box, now, page }, plan, { canLand, canStart, timeAtY });
    if (target !== undefined) aim(target);
  });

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
    if (!canMove || resizeRef.current || target.closest(".ag-resize, .ag-stay-checkout")) return;
    const found = grabCard(plan, isPlaceToStay, target, firstOf(event.touches));
    if (!found) return;
    holding.stop();
    grab.current = found;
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

  return {
    lifted,
    held: canResize ? held : undefined,
    ghost,
    forgetTap,
    swallowTap,
  };
}
