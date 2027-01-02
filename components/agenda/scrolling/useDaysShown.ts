import { type RefObject, useEffect, useEffectEvent } from "react";
import { watchSize } from "../../ui/hooks/useResize";
import { daysShown } from "./agendaViewport";

export function useDaysShown(
  scrollRef: RefObject<HTMLDivElement | null>,
  days: string[],
  onDaysShown?: (days: string[]) => void,
) {
  const tell = useEffectEvent((box: HTMLElement) => onDaysShown?.(daysShown(box)));
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => tell(box);
    update();
    const stop = watchSize(
      [box, box.firstElementChild].filter((part) => part !== null),
      update,
    );
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      stop();
      box.removeEventListener("scroll", update);
    };
  }, [scrollRef, days]);
}
