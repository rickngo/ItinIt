import { useRef, useState } from "react";
import { useListener } from "../../ui/hooks/useListener";

const controls = "button, a, input, select, textarea, label, [role=option]";

export function useTypesAfterName(window: { name?: string; open: (name: "type") => void }) {
  const [shown, setShown] = useState(window.name === "type");
  const press = useRef<Element>(null);
  useListener(
    "document",
    "pointerdown",
    ({ target }) => {
      press.current = target as Element;
    },
    { capture: true },
  );
  useListener("document", "keydown", () => (press.current = null), { capture: true });
  if (window.name === "type" && !shown) setShown(true);

  function ask(named: boolean) {
    if (!named || shown || window.name) return false;
    window.open("type");
    return true;
  }
  return {
    entered: (named: boolean, submit: () => void) => {
      if (!ask(named)) submit();
    },
    left: (named: boolean) => {
      const away = document.activeElement?.matches(".name-heading input");
      const at = press.current;
      const elsewhere =
        at &&
        !at.closest(".name-heading") &&
        (!at.closest(".activity-panel") || at.closest(controls) !== null);
      if (!away && !elsewhere) ask(named);
    },
  };
}
