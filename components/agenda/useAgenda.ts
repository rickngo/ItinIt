import { type RefObject, useRef, useState } from "react";
import { useFar } from "../ui/hooks/useFar";
import { useSteady } from "../ui/hooks/useSteady";
import type { AgendaOptions, AgendaView } from "./agendaProps";
import { type Moving, movingDays, pickedOn, still } from "./dragging/movingDays";
import { useAgendaDrag } from "./dragging/useAgendaDrag";
import { type AgendaPlan, useAgendaPlan } from "./useAgendaPlan";
import { useItineraryMenu } from "./menu/useItineraryMenu";
import { useAgendaResize } from "./dragging/useAgendaResize";
import { useAgendaScroll } from "./scrolling/useAgendaScroll";
import { useDaysShown } from "./scrolling/useDaysShown";
import { usePlacementFeedback } from "./dragging/usePlacementFeedback";
import { usePossibleStops } from "./days/usePossibleStops";
import { useTouchDrag } from "./dragging/useTouchDrag";
import { useTripListScroll } from "./scrolling/useTripListScroll";

type ScrollRef = RefObject<HTMLDivElement | null>;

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
  const calm = { ...plan, ...resize, ...drag, ...stops, ...handlers, ...still, proposal };
  const live = { ...calm, ...moving };
  const { selection } = view;
  const picked = selection?.active ? selection.ids : undefined;
  const moves = movingDays(plan, moving);
  const pickedThere = pickedOn(plan, picked);
  return {
    ...live,
    ...touch,
    picked,
    menu,
    scrollRef,
    onDay: (day: string) => ({ ...(moves(day) ? live : calm), picked: pickedThere(day) }),
  };
}

export function useCalendar(options: AgendaOptions, view: AgendaView) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const plan = useAgendaPlan(options, view.selection, available);
  const scroll = useAgendaScroll(plan, view, scrollRef, pinned, setAvailable);
  useDaysShown(scrollRef, plan.days, view.onDaysShown);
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
