import { useEffectEvent, useLayoutEffect } from "react";
import { dialogInFront, staysOpenBehind, windowInFront } from "../windows/openWindows";

type Events = DocumentEventMap & WindowEventMap;
type Options = { active?: boolean; capture?: boolean };

export function useListener<Type extends keyof Events>(
  target: "document" | "window",
  types: Type | Type[],
  listen: (event: Events[Type]) => void,
  { active = true, capture = false }: Options = {},
) {
  const heard = useEffectEvent((event: Event) => listen(event as Events[Type]));
  const names = [types].flat().join(" ");
  useLayoutEffect(() => {
    if (!active) return;
    const source = target === "window" ? window : document;
    for (const name of names.split(" ")) source.addEventListener(name, heard, capture);
    return () => {
      for (const name of names.split(" ")) source.removeEventListener(name, heard, capture);
    };
  }, [target, names, active, capture]);
}

type Outside = Options & { focus?: boolean };

export function useOutsidePress(
  inside: (target: Element) => boolean,
  leave: (target: Element) => void,
  { focus, ...options }: Outside = {},
) {
  useListener(
    "document",
    focus ? ["pointerdown", "focusin"] : ["pointerdown"],
    ({ target }) => {
      if (target instanceof Element && !inside(target) && !staysOpenBehind(target)) leave(target);
    },
    options,
  );
}

export function useEscape(close: () => void, active: boolean, target: "document" | "window" = "document") {
  useListener(
    target,
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || windowInFront()) return;
      event.preventDefault();
      close();
    },
    { active },
  );
}

export function useEscapeFirst(close: () => void, active: boolean, { inDialogs = false } = {}) {
  useListener(
    "window",
    "keydown",
    (event) => {
      if (event.key !== "Escape" || (!inDialogs && dialogInFront())) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    },
    { active, capture: true },
  );
}
