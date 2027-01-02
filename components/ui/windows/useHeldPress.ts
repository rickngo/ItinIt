import { useRef } from "react";
import { useListener } from "../hooks/useListener";
import { staysOpenBehind } from "./openWindows";

export function useHeldPress(inside: (target: Element) => boolean, error: string) {
  const seen = useRef(error);
  useListener("document", "pointerdown", () => void (seen.current = error), { capture: true });
  useListener(
    "document",
    "click",
    (event) => {
      const { target } = event;
      if (!error || seen.current === error || !(target instanceof Element)) return;
      if (inside(target) || staysOpenBehind(target)) return;
      seen.current = error;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );
}
