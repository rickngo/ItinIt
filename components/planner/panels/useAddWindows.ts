import { useRef, useState } from "react";
import { useListener } from "../../ui/hooks/useListener";
import type { VisitEditor } from "./useVisitPanels";

type Spot = { left: number; top: number; width: number; height: number };
type Pressed = { spot: Spot; button?: Element };
export type ShownWindow = Pressed & { editor: VisitEditor };

function spotOf({ left, top, width, height }: Spot): Spot {
  return { left, top, width, height };
}

const openerOf = (button: Element) => {
  const menu = button.closest("[popover]");
  return (menu?.id && document.querySelector(`[popovertarget="${CSS.escape(menu.id)}"]`)) || button;
};

export function useAddWindows() {
  const [shown, show] = useState<ShownWindow>();
  const pressed = useRef<Pressed>({ spot: { left: 0, top: 0, width: 0, height: 0 } });
  const closing = useRef(false);
  useListener(
    "document",
    ["pointerup", "drop"],
    ({ clientX, clientY }) => {
      pressed.current = { spot: { left: clientX, top: clientY, width: 0, height: 0 } };
    },
    { capture: true },
  );
  useListener(
    "document",
    "click",
    ({ target }) => {
      const button = (target as Element).closest("button");
      if (!button) return;
      const opener = openerOf(button);
      pressed.current = { spot: spotOf(opener.getBoundingClientRect()), button: opener };
    },
    { capture: true },
  );
  useListener(
    "document",
    "pointerdown",
    ({ target }) => {
      closing.current = !!shown?.button?.contains(target as Element);
    },
    { capture: true },
  );
  useListener("document", "keydown", () => (closing.current = false), { capture: true });
  return {
    shown,
    open(editor: VisitEditor) {
      if (!closing.current) show({ ...pressed.current, editor });
      closing.current = false;
    },
    close: () => show(undefined),
  };
}
export type AddWindows = ReturnType<typeof useAddWindows>;
