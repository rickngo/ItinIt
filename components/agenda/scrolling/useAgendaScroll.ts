import type { ItemId } from "@/lib/model";
import { type RefObject, useEffectEvent, useLayoutEffect } from "react";
import { watchSize } from "../../ui/hooks/useResize";
import type { AgendaView } from "../agendaProps";
import type { AgendaPlan } from "../useAgendaPlan";
import { roomForDays, sizeDays, sizePinned } from "./agendaSizes";
import { revealItem } from "./revealItem";
import { useDayPosition } from "./useDayPosition";
import { useHourPosition } from "./useHourPosition";
import { usePager } from "./usePager";
import { usePanelRoom } from "./usePanelRoom";

/** Measures the calendar and keeps its place. What it measures first decides where the rest scrolls to. */
export function useAgendaScroll(
  plan: AgendaPlan,
  { editingDay, focusDay, onVisibleDay, panelOpen, reveal }: AgendaView,
  scrollRef: RefObject<HTMLDivElement | null>,
  pinned: RefObject<HTMLDivElement | null>,
  setAvailable: (height: number) => void,
) {
  const { days, hasFlexible, list, onEdit, overview, settings, travelerId, workspaceAgenda } = plan;
  const position = useDayPosition(focusDay, onVisibleDay);
  const panelRoom = usePanelRoom({ panelOpen, editingDay }, position.moveTo);
  const pager = usePager(scrollRef);
  const alignDay = useEffectEvent(position.alignDay);
  const makeRoom = useEffectEvent(panelRoom.makeRoom);
  const updateLimits = useEffectEvent(pager.updateLimits);
  const resized = useEffectEvent((box: HTMLElement) => {
    panelRoom.forget();
    position.alignDay(box);
    panelRoom.makeRoom(box);
  });

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => updateLimits(box);
    let room = roomForDays(box);
    if (workspaceAgenda && !box.style.getPropertyValue("--auto-days")) {
      if (room > 0) sizeDays(box, room);
      alignDay(box);
    }
    const measure = () => {
      if (box.clientHeight && pinned.current) setAvailable(sizePinned(box, pinned.current));
      const latest = roomForDays(box);
      if (latest > 0 && latest !== room) {
        room = latest;
        if (workspaceAgenda) sizeDays(box, room);
        resized(box);
      }
      update();
    };
    measure();
    const parts = [box, pinned.current, box.firstElementChild, box.querySelector(".ag-upper-rows")];
    const stop = watchSize(
      parts.filter((part) => part !== null),
      measure,
    );
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      stop();
      box.removeEventListener("scroll", update);
    };
  }, [
    days.length,
    settings.anytime,
    hasFlexible,
    workspaceAgenda,
    overview,
    list,
    scrollRef,
    pinned,
    setAvailable,
  ]);

  const hasDay = Boolean(focusDay);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && hasDay) alignDay(box);
  }, [hasDay, settings.days, list, travelerId, overview, scrollRef]);

  const followHour = useHourPosition(plan, scrollRef);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    makeRoom(box);
    updateLimits(box);
  }, [panelOpen, editingDay, scrollRef]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && reveal) revealItem(box, reveal, pinned.current, alignDay);
  }, [reveal, scrollRef, pinned]);

  const { scrollLimits, page, stopPaging } = pager;
  return {
    scrollLimits,
    page,
    stopPaging,
    followScroll: (box: HTMLElement) => {
      followHour(box);
      position.follow(box);
    },
    rememberClickedDay: position.rememberClickedDay,
    onEdit: onEdit && ((id: ItemId) => onEdit(id, position.clickedDay())),
  };
}
