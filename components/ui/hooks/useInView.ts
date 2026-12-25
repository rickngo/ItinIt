import { useEffectEvent, useLayoutEffect } from "react";

/** Brings what was just chosen into view, and again when the list is laid out differently. */
export function useInView(find: () => HTMLElement | null | undefined, chosen?: string, layout?: string) {
  const show = useEffectEvent(() => {
    const element = find();
    if (element?.offsetWidth) element.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  useLayoutEffect(() => {
    if (chosen) show();
  }, [chosen, layout]);
}
