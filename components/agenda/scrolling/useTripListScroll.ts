import { type RefObject, useEffectEvent, useLayoutEffect, useRef } from "react";
import { watchSize } from "../../ui/hooks/useResize";
import type { AgendaView } from "../agendaProps";
import { sure } from "@/lib/sure";

const sections = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>("[data-ag-section]")];

export function useTripListScroll(
  { focusDay, onVisibleDay, reveal }: AgendaView,
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const gliding = useRef<number>(undefined);

  function glide(box: HTMLElement, top: number, smooth: boolean) {
    const target = Math.round(Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight)));
    if (Math.abs(target - box.scrollTop) < 2) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gliding.current = target;
    box.scrollTo({ top: target, behavior: smooth && !still ? "smooth" : "instant" });
  }
  const dayTop = (box: HTMLElement, day?: string) =>
    sections(box).find((section) => section.dataset.agSection === day)?.offsetTop;

  const open = useEffectEvent((box: HTMLElement) => {
    const top = dayTop(box, focusDay);
    if (top !== undefined) glide(box, top, false);
  });
  useLayoutEffect(() => {
    const box = sure(scrollRef.current);
    const measure = () => {
      if (!box.clientHeight) return;
      box.style.setProperty("--ag-list-height", box.clientHeight + "px");
      const head = box.querySelector<HTMLElement>("[data-ag-header]");
      box.style.scrollPaddingTop = (head?.offsetHeight ?? 0) + "px";
    };
    measure();
    open(box);
    return watchSize([box], measure);
  }, [scrollRef]);

  const shown = useRef(reveal);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !reveal || shown.current === reveal) return;
    shown.current = reveal;
    const { day, item, region } = reveal;
    const card = item && box.querySelector<HTMLElement>(`[data-ag-entry="${CSS.escape(region || item)}"]`);
    const top = dayTop(box, day);
    if (!card) {
      if (top !== undefined) glide(box, top, true);
      return;
    }
    const head = parseFloat(box.style.scrollPaddingTop) || 0;
    const from = card.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (from < head || from + card.offsetHeight > box.clientHeight)
      glide(box, box.scrollTop + from - head - 12, true);
    card.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [reveal, scrollRef]);

  function followScroll(box: HTMLElement) {
    if (gliding.current !== undefined) {
      if (Math.abs(box.scrollTop - gliding.current) < 2) gliding.current = undefined;
      return;
    }
    const day = sections(box).findLast((section) => section.offsetTop <= box.scrollTop + 40);
    if (day) onVisibleDay?.(sure(day.dataset.agSection));
  }
  function stopPaging() {
    gliding.current = undefined;
  }
  return { followScroll, stopPaging };
}
