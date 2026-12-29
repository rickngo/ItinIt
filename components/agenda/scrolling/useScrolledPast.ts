import { type RefObject, useSyncExternalStore } from "react";

/** Whether the calendar has scrolled a point of its hours out of sight above. */
export function useScrolledPast(inside: RefObject<HTMLElement | null>, top: number) {
  const calendar = () => inside.current?.closest(".ag-scroll");
  return useSyncExternalStore(
    (changed) => {
      const box = calendar();
      box?.addEventListener("scroll", changed, { passive: true });
      return () => box?.removeEventListener("scroll", changed);
    },
    () => (calendar()?.scrollTop ?? 0) > top,
    () => false,
  );
}
