import { type RefObject, useLayoutEffect } from "react";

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
