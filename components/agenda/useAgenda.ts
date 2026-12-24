import { type RefObject, useRef, useState } from "react";
import type { AgendaOptions } from "./agendaProps";
import { useAgendaDrag } from "./useAgendaDrag";
import { type AgendaPlan, useAgendaPlan } from "./useAgendaPlan";
import { useAgendaResize } from "./useAgendaResize";
import { useAgendaScroll } from "./useAgendaScroll";
import { usePlacementFeedback } from "./usePlacementFeedback";
import { usePossibleStops } from "./usePossibleStops";
import { useTouchDrag } from "./useTouchDrag";
import { useTripListScroll } from "./useTripListScroll";

type ScrollRef = RefObject<HTMLDivElement | null>;

/** The plan together with dragging and resizing it, however it is laid out. */
function useAgendaActions(plan: AgendaPlan, scrollRef: ScrollRef) {
  const resize = useAgendaResize(plan.hourHeight);
  const drag = useAgendaDrag(plan, resize);
  const placing = usePlacementFeedback(plan, drag.dropTarget, resize.preview, scrollRef);
  const stops = usePossibleStops();
  return { ...plan, ...resize, ...drag, ...placing, ...stops, scrollRef };
}

/** The days beside each other, which scroll sideways. */
export function useCalendar(options: AgendaOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const plan = useAgendaPlan(options, available);
  const actions = useAgendaActions(plan, scrollRef);
  const scroll = useAgendaScroll(plan, scrollRef, pinned, setAvailable, actions.setOpenRegion);
  const touch = useTouchDrag(plan, actions, actions, scrollRef, scroll.page);
  return { ...actions, ...scroll, ...touch, pinned };
}
export type CalendarState = ReturnType<typeof useCalendar>;

/** The days below each other, as one list. */
export function useTripList(options: AgendaOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const plan = useAgendaPlan(options, 0);
  const actions = useAgendaActions(plan, scrollRef);
  const scroll = useTripListScroll(plan, scrollRef, actions.setOpenRegion);
  const touch = useTouchDrag(plan, actions, actions, scrollRef);
  return { ...actions, ...scroll, ...touch };
}

/** What every part of the itinerary needs, in the calendar and in the list. */
export type AgendaState = ReturnType<typeof useAgendaActions> & ReturnType<typeof useTouchDrag>;
