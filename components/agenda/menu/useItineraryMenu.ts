import type { SeparatePlansId, ItemId } from "@/lib/model";
import { type MouseEvent, type RefObject, useState } from "react";
import { useContextMenu } from "../../ui/hooks/useContextMenu";
import type { Gap } from "../agendaLayout";
import type { AgendaPlan } from "../useAgendaPlan";
import { sure } from "@/lib/sure";

type FreeTime = Pick<Gap, "before" | "after"> & { day: string; minute: number };
export type MenuTarget =
  | { kind: "item"; id: ItemId }
  | { kind: "separatePlans"; id: SeparatePlansId }
  | ({ kind: "freeTime" } & FreeTime);

export function useItineraryMenu(
  { canAdd, canEdit }: AgendaPlan,
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const { anchor, close, open, shown } = useContextMenu<MenuTarget>();
  const [naming, setNaming] = useState<number>();
  return {
    menu: {
      anchor,
      shown,
      close,
      adding: !!shown && naming === shown.serial,
      startNaming: () => setNaming(shown?.serial),
    },
    onMenu(event: MouseEvent, target: MenuTarget) {
      if (target.kind === "freeTime" ? canAdd : canEdit)
        open(event, target, sure(sure(scrollRef.current).querySelector(".ag-surface")));
    },
  };
}
