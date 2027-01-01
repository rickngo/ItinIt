import { type RefObject, useEffectEvent, useLayoutEffect } from "react";

export function watchSize(elements: Iterable<Element>, changed: () => void) {
  // eslint-disable-next-line no-restricted-globals -- This is the shared one.
  const observer = new ResizeObserver(changed);
  for (const element of elements) observer.observe(element);
  return () => observer.disconnect();
}

export const watchPage = (changed: () => void) => watchSize([document.documentElement], changed);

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
    return watchSize([element], () => changed(element));
  }, [ref, again]);
}
