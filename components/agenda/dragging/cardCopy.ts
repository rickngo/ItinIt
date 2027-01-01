import type { DragEvent } from "react";
import { sure } from "@/lib/sure";

export const separatePlansCard = (inside: Element, id: string) =>
  inside
    .closest("[data-ag-day]")
    ?.querySelector<HTMLElement>(
      `.ag-separate-plans[data-ag-entry="${CSS.escape(id)}"], .ag-separate-plans-list[data-ag-entry="${CSS.escape(id)}"]`,
    ) ?? undefined;

function bare(card: HTMLElement) {
  const copy = card.cloneNode(true) as HTMLElement;
  for (const name of ["data-ag-entry", "data-held", "data-transport", "data-side"])
    copy.removeAttribute(name);
  copy
    .querySelectorAll(".ag-resize, .ag-separate-plans > .ag-separate-plans-header, .ag-separate-plans-others")
    .forEach((part) => part.remove());
  return copy;
}

/** The plans in separate plans stand beside their card in the page, so a copy has to gather them. */
export function copyCard(card: HTMLElement) {
  const box = card.getBoundingClientRect();
  const copy = bare(card);
  Object.assign(copy.style, {
    position: "relative",
    inset: "0",
    width: box.width + "px",
    height: box.height + "px",
    margin: "0",
  });
  if (!card.matches(".ag-separate-plans")) return copy;
  for (const plan of sure(card.parentElement).querySelectorAll<HTMLElement>(
    ":scope > :is(.ag-event, .ag-region)",
  )) {
    const at = plan.getBoundingClientRect();
    if (at.top < box.top - 1 || at.top >= box.bottom) continue;
    const inside = bare(plan);
    Object.assign(inside.style, {
      top: at.top - box.top + "px",
      left: at.left - box.left + "px",
      width: at.width + "px",
      height: at.height + "px",
    });
    copy.append(inside);
  }
  return copy;
}

export function showDragged(event: DragEvent, card: HTMLElement) {
  const { left, top } = card.getBoundingClientRect();
  const copy = copyCard(card);
  Object.assign(copy.style, { position: "fixed", inset: "0 auto auto -9999px" });
  sure(card.closest(".ag-board")).append(copy);
  event.dataTransfer.setDragImage(copy, event.clientX - left, event.clientY - top);
  window.addEventListener("drag", () => copy.remove(), { once: true });
}
