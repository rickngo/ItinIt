import { type RefObject, useLayoutEffect, useRef } from "react";

/** Which hour is at the top, kept when the hours get another height. The list has its own position. */
export function useHourPosition(
  {
    firstHour,
    hourHeight,
    list,
    opening,
  }: Record<"firstHour" | "hourHeight" | "opening", number> & { list: boolean },
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const place = useRef({ opening, hour: opening, listTop: 0 });
  useLayoutEffect(() => {
    const at = place.current;
    if (at.opening !== opening) place.current = { ...at, opening, hour: opening };
    const box = scrollRef.current;
    if (!box) return;
    const { hour, listTop } = place.current;
    box.scrollTop = list ? listTop : Math.max(0, (hour - firstHour) * hourHeight);
  }, [firstHour, hourHeight, list, opening, scrollRef]);

  return function follow(box: HTMLElement) {
    if (list) place.current.listTop = box.scrollTop;
    else place.current.hour = firstHour + box.scrollTop / hourHeight;
  };
}
