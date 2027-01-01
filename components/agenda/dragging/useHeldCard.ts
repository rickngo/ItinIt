import { type MouseEvent, useRef, useState } from "react";
import { useOutsidePress } from "../../ui/hooks/useListener";

/** The card that was lifted and let go, which shows its edges to drag until a tap elsewhere. That tap does nothing else. */
export function useHeldCard() {
  const [held, hold] = useState<string>();
  const swallow = useRef(false);
  useOutsidePress(
    (target) => !!target.closest(`[data-ag-item="${CSS.escape(held ?? "")}"]`),
    (target) => {
      swallow.current = !!target.closest(".ag-scroll");
      hold(undefined);
    },
    { active: !!held, capture: true },
  );
  return {
    held,
    hold,
    forgetTap: () => {
      if (!held) swallow.current = false;
    },
    swallowTap: (event: MouseEvent) => {
      if (!swallow.current) return false;
      swallow.current = false;
      event.preventDefault();
      event.stopPropagation();
      return true;
    },
  };
}
