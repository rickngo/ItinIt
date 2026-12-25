import { useEffectEvent, useLayoutEffect } from "react";

export function useInView(find: () => HTMLElement | null | undefined, chosen?: string, layout?: string) {
  const show = useEffectEvent(() => {
    const element = find();
    if (element?.offsetWidth) element.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  useLayoutEffect(() => {
    if (chosen) show();
  }, [chosen, layout]);
}
