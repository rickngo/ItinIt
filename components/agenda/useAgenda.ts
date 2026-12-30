import { type RefObject, useRef, useState } from "react";
import { useFar } from "../ui/hooks/useFar";
import { useSame } from "../ui/hooks/useSame";
import { useSteady } from "../ui/hooks/useSteady";
import type { AgendaOptions, AgendaView } from "./agendaProps";
import { type Moving, still, useMovingDays } from "./dragging/movingDays";
import { useAgendaDrag } from "./dragging/useAgendaDrag";
import { type AgendaPlan, useAgendaPlan } from "./useAgendaPlan";
import { useItineraryMenu } from "./menu/useItineraryMenu";
import { useAgendaResize } from "./dragging/useAgendaResize";
import { useAgendaScroll } from "./scrolling/useAgendaScroll";
import { usePlacementFeedback } from "./dragging/usePlacementFeedback";
import { usePossibleStops } from "./days/usePossibleStops";
import { useTouchDrag } from "./dragging/useTouchDrag";
import { useTripListScroll } from "./scrolling/useTripListScroll";

type ScrollRef = RefObject<HTMLDivElement | null>;

/** Days get `calm` until something moves on them, so that a drag or an open list redraws only its own days. */
function useAgendaState(
  plan: AgendaPlan,
  view: AgendaView,
  scrollRef: ScrollRef,
  scroll: { page?: (direction: number) => void; onEdit?: AgendaOptions["onEdit"] },
) {
  const resize = useAgendaResize(plan.hourHeight);
  const { dropTarget, ...drag } = useAgendaDrag(plan, resize);
  const { feedback, proposal } = usePlacementFeedback(plan, dropTarget, resize.preview, scrollRef);
  const { openRegion, notePress, closeStops, ...stops } = usePossibleStops(plan, view.reveal);
  const { lifted, held, ...touch } = useTouchDrag(plan, drag, resize, scrollRef, scroll.page);
  const { menu, onMenu } = useItineraryMenu(plan, scrollRef);
  const { opened, now, nowPlace, today } = plan;
  const moving: Moving = {
    dropTarget,
    preview: resize.preview,
    feedback,
    openRegion,
    lifted,
    held,
    opened,
    now,
    nowPlace,
    today,
  };
  const handlers = useSteady({ notePress, closeStops, onMenu, onEdit: scroll.onEdit ?? plan.onEdit });
  const calm = useSame({ ...plan, ...resize, ...drag, ...stops, ...handlers, ...still, proposal });
  const live = useSame({ ...calm, ...moving });
  const moves = useMovingDays(plan, moving);
  return { ...live, ...touch, menu, scrollRef, onDay: (day: string) => (moves(day) ? live : calm) };
}

export function useCalendar(options: AgendaOptions, view: AgendaView) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const plan = useAgendaPlan(options, view.selection, available);
  const scroll = useAgendaScroll(plan, view, scrollRef, pinned, setAvailable);
  useFar(scrollRef, "[data-ag-day]", plan.days);
  const state = useAgendaState(plan, view, scrollRef, scroll);
  return { ...state, ...scroll, ...view, pinned };
}
export type CalendarState = ReturnType<typeof useCalendar>;

export function useTripList(options: AgendaOptions, view: AgendaView) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const plan = useAgendaPlan(options, view.selection, 0);
  const scroll = useTripListScroll(view, scrollRef);
  useFar(scrollRef, "[data-ag-section]", plan.days);
  const state = useAgendaState(plan, view, scrollRef, {});
  return { ...state, ...scroll, ...view };
}
export type BoardState = CalendarState | ReturnType<typeof useTripList>;

export type AgendaState = ReturnType<CalendarState["onDay"]>;
