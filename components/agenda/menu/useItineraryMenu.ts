import { type MouseEvent, type RefObject, useState } from "react";
import { useAnchor } from "../../ui/hooks/useAnchor";
import type { AgendaPlan } from "../useAgendaPlan";
import type { Gap } from "../agendaLayout";

type FreeTime = Pick<Gap, "before" | "after"> & { day: string; minute: number };
export type MenuTarget =
  { kind: "item"; id: string } | { kind: "separatePlans"; id: string } | ({ kind: "freeTime" } & FreeTime);
export type OpenMenu = {
  target: MenuTarget;
  at: { left: number; top: number };
  serial: number;
  adding?: boolean;
};

const byTouch = (event: MouseEvent) =>
  ["touch", "pen"].includes((event.nativeEvent as Partial<PointerEvent>).pointerType ?? "");

/** Holding a finger on a card lifts it, so only a mouse or the keyboard opens the menu. */
export function useItineraryMenu(
  { canAdd, canEdit }: AgendaPlan,
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const anchor = useAnchor("--menu");
  const [shown, show] = useState<OpenMenu>();
  return {
    menu: {
      anchor,
      shown,
      close: () => show(undefined),
      startNaming: () => show((menu) => menu && { ...menu, adding: true }),
    },
    onMenu(event: MouseEvent, target: MenuTarget) {
      const allowed = target.kind === "freeTime" ? canAdd : canEdit;
      if (!allowed || event.defaultPrevented || byTouch(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const surface = scrollRef.current!.querySelector(".ag-surface")!.getBoundingClientRect();
      const at = { left: event.clientX - surface.left, top: event.clientY - surface.top };
      show((last) => ({ target, at, serial: (last?.serial ?? 0) + 1 }));
    },
  };
}
