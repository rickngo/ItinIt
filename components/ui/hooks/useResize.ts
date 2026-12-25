import { type RefObject, useEffectEvent, useLayoutEffect } from "react";

export function useResize<T extends HTMLElement>(
  ref: RefObject<T | null>,
  measure: (element: T) => void,
  again?: string,
) {
  const changed = useEffectEvent(measure);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    changed(element);
    const observer = new ResizeObserver(() => changed(element));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, again]);
}
