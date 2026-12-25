import { type RefObject, useRef, useState } from "react";
import type { AgendaOptions } from "./agendaProps";
import { useAgendaDrag } from "./dragging/useAgendaDrag";
import { type AgendaPlan, useAgendaPlan } from "./useAgendaPlan";
import { useAgendaResize } from "./dragging/useAgendaResize";
import { useAgendaScroll } from "./scrolling/useAgendaScroll";
import { usePlacementFeedback } from "./dragging/usePlacementFeedback";
import { usePossibleStops } from "./days/usePossibleStops";
import { useTouchDrag } from "./dragging/useTouchDrag";
import { useTripListScroll } from "./scrolling/useTripListScroll";

type ScrollRef = RefObject<HTMLDivElement | null>;

function useAgendaActions(plan: AgendaPlan, scrollRef: ScrollRef) {
  const resize = useAgendaResize(plan.hourHeight);
  const drag = useAgendaDrag(plan, resize);
  const placing = usePlacementFeedback(plan, drag.dropTarget, resize.preview, scrollRef);
  const stops = usePossibleStops(plan);
  return { ...plan, ...resize, ...drag, ...placing, ...stops, scrollRef };
}

export function useCalendar(options: AgendaOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const plan = useAgendaPlan(options, available);
  const actions = useAgendaActions(plan, scrollRef);
  const scroll = useAgendaScroll(plan, scrollRef, pinned, setAvailable);
  const touch = useTouchDrag(plan, actions, actions, scrollRef, scroll.page);
  return { ...actions, ...scroll, ...touch, pinned };
}
export type CalendarState = ReturnType<typeof useCalendar>;

export function useTripList(options: AgendaOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const plan = useAgendaPlan(options, 0);
  const actions = useAgendaActions(plan, scrollRef);
  const scroll = useTripListScroll(plan, scrollRef);
  const touch = useTouchDrag(plan, actions, actions, scrollRef);
  return { ...actions, ...scroll, ...touch };
}

export type AgendaState = ReturnType<typeof useAgendaActions> & ReturnType<typeof useTouchDrag>;
