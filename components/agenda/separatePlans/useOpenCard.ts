import type { RefObject } from "react";
import { sure } from "@/lib/sure";
import { useEscape, useListener } from "../../ui/hooks/useListener";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { type SeparatePlansSpan, separatePlansEdge } from "../agendaLayout";
import { gutterWidth, panelCover } from "../scrolling/agendaViewport";
import type { AgendaState } from "../useAgenda";
import { type OpenSeparatePlans, showsOpen } from "./useSeparatePlans";

const planWidth = (words: number) => words * readTextScale() + separatePlansEdge;

function findRoom(column: HTMLElement, others: number): Pick<OpenSeparatePlans, "side" | "width"> {
  const box = sure(column.closest<HTMLElement>(".ag-scroll"));
  const day = column.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  const gutter = gutterWidth(box);
  const right = view.left + box.clientWidth - panelCover(box) - day.right;
  const left = day.left - view.left - gutter;
  const narrowestPlan = planWidth(130);
  const wanted = others * Math.max(narrowestPlan, Math.min(planWidth(240), day.width));
  if (right >= wanted) return { side: "right", width: wanted };
  if (left >= wanted) return { side: "left", width: wanted };
  const most = Math.max(left, right);
  if (most >= others * narrowestPlan) return { side: right >= left ? "right" : "left", width: most };
  if (day.width >= (others + 1) * narrowestPlan) return { side: "over", width: 0 };
  return { side: "switch", width: 0 };
}

export function useOpenCard(
  agenda: AgendaState,
  span: SeparatePlansSpan,
  card: RefObject<HTMLDivElement | null>,
  edge: RefObject<HTMLButtonElement | null>,
) {
  const { onPublicGroup, opened, openSeparatePlans, settings, showPath } = agenda;
  const { separatePlans, day } = span;
  const shown = showsOpen(opened, span) ? opened : undefined;
  const open = !!shown;

  function close(focus: boolean) {
    openSeparatePlans(undefined);
    if (!onPublicGroup) showPath(separatePlans);
    if (focus) edge.current?.focus({ preventScroll: true });
  }
  useEscape(() => close(true), open);
  useListener("document", "dragstart", () => close(false), { active: open });
  useListener("window", "resize", () => close(false), { active: open });
  useListener(
    "document",
    "click",
    ({ target, clientX: x, clientY: y }) => {
      if (sure(card.current).contains(target as Node)) return;
      const { left, right, top, bottom } = sure(card.current).getBoundingClientRect();
      const onCard =
        (target as Element).closest(".ag-scroll") && x >= left && x <= right && y >= top && y <= bottom;
      if (!onCard) close(false);
    },
    { active: open, capture: true },
  );

  function toggle() {
    if (open) return close(true);
    const column = sure(sure(card.current).closest<HTMLElement>(".ag-column"));
    const place =
      settings.phone || onPublicGroup
        ? ({ side: "switch", width: 0 } as const)
        : findRoom(column, separatePlans.paths.length - 1);
    openSeparatePlans({ id: separatePlans.id, day, ...place });
  }

  return { shown, close, toggle };
}
