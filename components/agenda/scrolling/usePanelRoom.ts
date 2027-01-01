import { useRef } from "react";
import { firstOf } from "@/lib/sure";
import { onPhone } from "../../planner/layout/workspaceLayout";
import { dayHeaders, dayVisible, gutterWidth, panelCover } from "./agendaViewport";

/** Moves the day being edited out from under the open panel, and back once the panel closes. */
export function usePanelRoom(
  { panelOpen, editingDay }: { panelOpen?: boolean; editingDay?: string },
  moveTo: (box: HTMLElement, left: number) => void,
) {
  const shifted = useRef<{ from: number; to: number }>(undefined);
  return {
    forget() {
      shifted.current = undefined;
    },
    makeRoom(box: HTMLElement) {
      if (!box.clientWidth || onPhone()) return;
      const limit = (left: number) => Math.min(left, box.scrollWidth - box.clientWidth);
      const last = shifted.current;
      const from = last && Math.abs(box.scrollLeft - limit(last.to)) < 2 ? last.from : undefined;
      if (!panelOpen) {
        shifted.current = undefined;
        if (from !== undefined) moveTo(box, from);
        return;
      }
      const headers = dayHeaders(box);
      const header = headers.find((h) => h.dataset.agHeader === editingDay);
      if (!header || dayVisible(box, header)) return;
      const before = box.scrollLeft;
      const start = (h: HTMLElement) => h.offsetLeft - firstOf(headers).offsetLeft;
      const room = box.clientWidth - gutterWidth(box) - panelCover(box);
      const target =
        start(header) < before
          ? header
          : (headers.find((h) => start(h) >= start(header) + header.offsetWidth - room - 1) ?? header);
      moveTo(box, Math.min(start(target), start(header)));
      shifted.current = { from: from ?? before, to: box.scrollLeft };
    },
  };
}
