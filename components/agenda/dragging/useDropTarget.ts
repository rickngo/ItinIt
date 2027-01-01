import { useRef, useState } from "react";
import { useListener } from "../../ui/hooks/useListener";
import type { DropTarget } from "./landing";
import { useEdgeScroll } from "./useEdgeScroll";

export function useDropTarget(canMove: boolean) {
  const { scrollWhileDragging, stopEdgeScroll } = useEdgeScroll(canMove);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const aimed = useRef<DropTarget | null>(null);

  function clearDropTarget() {
    stopEdgeScroll();
    setDropTarget(null);
  }
  useListener("window", "dragend", clearDropTarget);
  useListener("window", "drop", clearDropTarget, { capture: true });

  function aim(target: DropTarget | null) {
    aimed.current = target;
    setDropTarget((previous) =>
      previous &&
      target &&
      previous.day === target.day &&
      previous.minute === target.minute &&
      previous.parentId === target.parentId &&
      previous.strip === target.strip
        ? previous
        : target,
    );
  }

  return { aim, dropTarget, landing: () => aimed.current, scrollWhileDragging, stopEdgeScroll };
}
