import { type RefObject, useEffectEvent, useLayoutEffect, useRef } from "react";
import type { AgendaPlan } from "./useAgendaPlan";

const sections = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>("[data-ag-section]")];

/** Which day the list is at, and what brings another day or plan into view. */
export function useTripListScroll(
  plan: AgendaPlan,
  scrollRef: RefObject<HTMLDivElement | null>,
  setOpenRegion: (id: string) => void,
) {
  const { focusDay, onVisibleDay, reveal } = plan;
  // While the list glides to a chosen day, the days it passes are not chosen.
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
    const box = scrollRef.current!;
    // Room below the last day lets it reach the top, like every other day.
    const measure = () => {
      if (!box.clientHeight) return;
      box.style.setProperty("--ag-list-height", box.clientHeight + "px");
      const head = box.querySelector<HTMLElement>("[data-ag-header]");
      box.style.scrollPaddingTop = (head?.offsetHeight ?? 0) + "px";
    };
    measure();
    open(box);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [scrollRef]);

  const shown = useRef(reveal);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    // Opening the list already goes to the day. Only a later choice moves it.
    if (!box || !reveal || shown.current === reveal) return;
    shown.current = reveal;
    const { day, entry, region } = reveal;
    if (region) setOpenRegion(region);
    const card = entry && box.querySelector<HTMLElement>(`[data-ag-entry="${CSS.escape(region || entry)}"]`);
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
  }, [reveal, scrollRef, setOpenRegion]);

  /** Tells the planner which day the list is at. */
  function followScroll(box: HTMLElement) {
    if (gliding.current !== undefined) {
      if (Math.abs(box.scrollTop - gliding.current) < 2) gliding.current = undefined;
      return;
    }
    const day = sections(box).findLast((section) => section.offsetTop <= box.scrollTop + 40);
    if (day) onVisibleDay?.(day.dataset.agSection!);
  }
  /** The finger takes over from a glide. */
  function stopPaging() {
    gliding.current = undefined;
  }
  return { followScroll, stopPaging };
}
