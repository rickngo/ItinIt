import type { HTMLAttributes } from "react";
import { type AgendaItem, clockFields, isTimed, type SelectedId, type Trip } from "@/lib/model";
import type { Selection } from "../selection/selection";

/** What a press on a plan does while plans are being selected. With Shift, it takes the others of its kind in between. */
export function pickItem(
  { separatePlans }: Trip,
  items: AgendaItem[],
  { active, handlers, ids }: Pick<Selection, "handlers"> & Partial<Selection>,
  id: SelectedId,
): HTMLAttributes<HTMLElement> {
  const alike = () => {
    const source = items.find((i) => i.id === id);
    if (source?.kind === "stay") return items.filter((i) => i.kind === "stay");
    if (source?.kind === "idea")
      return items.filter((i) => i.kind === "idea" && i.parentId === source.parentId);
    return [...items.filter(isTimed), ...separatePlans.map((s) => ({ id: s.id, ...clockFields(s.time) }))];
  };
  const inOrder = () =>
    alike()
      .sort((a, b) => (a.date + "T" + a.time).localeCompare(b.date + "T" + b.time))
      .map((i) => i.id);
  return { "aria-pressed": active ? ids?.includes(id) : undefined, ...handlers(id, inOrder) };
}
