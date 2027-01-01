import { type RefObject, useRef, useState } from "react";
import { firstOf } from "@/lib/sure";
import { dayHeaders } from "./agendaViewport";

/** The buttons that go to earlier and later days. */
export function usePager(scrollRef: RefObject<HTMLDivElement | null>) {
  const [scrollLimits, setScrollLimits] = useState({ left: false, right: false });
  const paging = useRef<number>(undefined);

  function updateLimits(box: HTMLElement) {
    const left = box.scrollLeft > 3;
    const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 3;
    setScrollLimits((previous) =>
      previous.left === left && previous.right === right ? previous : { left, right },
    );
  }
  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const headers = dayHeaders(box);
    const starts = headers.map((header) => header.offsetLeft - firstOf(headers).offsetLeft);
    const from = paging.current ?? box.scrollLeft;
    const next =
      direction > 0 ? starts.find((start) => start > from + 3) : starts.findLast((start) => start < from - 3);
    const left = Math.min(next ?? (direction > 0 ? box.scrollWidth : 0), box.scrollWidth - box.clientWidth);
    paging.current = left;
    box.scrollTo({
      left,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
  function stopPaging() {
    paging.current = undefined;
  }
  return { scrollLimits, updateLimits, page, stopPaging };
}
