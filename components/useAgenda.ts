import { useRef, useState } from "react";
import type { AgendaOptions } from "./agendaProps";
import { useAgendaDrag } from "./useAgendaDrag";
import { useAgendaPlan } from "./useAgendaPlan";
import { useAgendaResize } from "./useAgendaResize";
import { useAgendaScroll } from "./useAgendaScroll";
import { usePlacementFeedback } from "./usePlacementFeedback";
import { usePossibleStops } from "./usePossibleStops";

/** The calendar's plan together with dragging, resizing and scrolling it. */
export function useAgenda(options: AgendaOptions) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const plan = useAgendaPlan(options, available);
  const resize = useAgendaResize(plan.hourHeight);
  const drag = useAgendaDrag(plan, resize);
  const placing = usePlacementFeedback(plan, drag.dropTarget, resize.preview, scrollRef, pinned);
  const stops = usePossibleStops();
  const scroll = useAgendaScroll(plan, scrollRef, pinned, setAvailable, stops.setOpenRegion);
  return { ...plan, ...resize, ...drag, ...placing, ...stops, ...scroll, scrollRef, pinned };
}
export type AgendaState = ReturnType<typeof useAgenda>;
