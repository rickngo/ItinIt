import { useEffect, useEffectEvent } from "react";
import { windowInFront } from "../windows/openWindows";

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
  useEffect(() => {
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
      if (target instanceof Element && !inside(target)) leave(target);
    },
    options,
  );
}

/**
 * Escape reaches a dialog, menu or window in front of the page first, then what is open on the
 * page (`document`), and last what fills it, such as the side panel (`window`).
 */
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

/** For what is in front of everything else: nothing behind it hears this Escape. */
export function useEscapeFirst(close: () => void, active: boolean) {
  useListener(
    "window",
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    },
    { active, capture: true },
  );
}
