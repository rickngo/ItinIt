import { sure } from "@/lib/sure";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { gutterWidth } from "./agendaViewport";
import { readableDays } from "../../planner/layout/workspaceLayout";

const rowsShare = 0.4;

/** In pixels at the normal text size, so larger text means less room. */
export const roomForDays = (box: HTMLElement) => (box.clientWidth - gutterWidth(box)) / readTextScale();

export function sizeDays(box: HTMLElement, room: number) {
  box.style.setProperty("--auto-days", String(readableDays(room)));
}

/** Gives the pinned rows their heights. Answers how much is left for the hours. */
export function sizePinned(box: HTMLElement, pinned: HTMLElement) {
  const header = pinned.offsetHeight;
  box.style.setProperty("--ag-header-height", header + "px");
  const rows = sure(box.querySelector<HTMLElement>(".ag-upper-rows"));
  const room = ((box.clientHeight - header) * rowsShare) / Math.max(1, rows.childElementCount);
  box.style.setProperty("--ag-row-room", room + "px");
  const above = header + rows.offsetHeight;
  box.style.setProperty("--ag-pinned-height", above + "px");
  box.style.scrollPaddingTop = above + "px";
  return Math.max(120, box.clientHeight - above);
}
