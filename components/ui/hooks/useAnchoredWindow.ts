import { type CSSProperties, useRef, useState } from "react";
import { useAnchor } from "./useAnchor";

export function useAnchoredWindow(prefix: string) {
  const anchor = useAnchor(prefix);
  const [open, setOpen] = useState(false);
  const closing = useRef(false);
  return {
    anchor,
    open,
    show: () => setOpen(true),
    close: () => setOpen(false),
    style: { anchorName: anchor } as CSSProperties,
    button: {
      "aria-haspopup": "true" as const,
      "aria-expanded": open,
      onPointerDown: () => {
        closing.current = open;
      },
      onClick: () => {
        setOpen(!closing.current);
        closing.current = false;
      },
    },
  };
}
export type AnchoredWindow = ReturnType<typeof useAnchoredWindow>;
