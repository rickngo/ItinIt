import { type RefObject, useLayoutEffect } from "react";

/**
 * Marks what lies more than a screen away with `data-far`, which the styles use to skip drawing it.
 * Searching the page and moving to it by keyboard still work. `again` names what the list shows now.
 */
export function useFar(ref: RefObject<HTMLElement | null>, parts: string, again?: unknown) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, rootBounds, target } of entries)
          if (rootBounds?.width) target.toggleAttribute("data-far", !isIntersecting);
      },
      { root: box, rootMargin: "100%" },
    );
    for (const part of box.querySelectorAll(parts)) observer.observe(part);
    return () => observer.disconnect();
  }, [ref, parts, again]);
}
