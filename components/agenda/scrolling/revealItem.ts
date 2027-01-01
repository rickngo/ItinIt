import type { AgendaView } from "../agendaProps";
import { dayVisible } from "./agendaViewport";

/** Brings a day on screen, and an item on it with the focus. */
export function revealItem(
  box: HTMLElement,
  { day, item, region }: NonNullable<AgendaView["reveal"]>,
  pinned: HTMLElement | null,
  alignDay: (box: HTMLElement, day: string) => HTMLElement | undefined,
) {
  const selector = item ? `[data-ag-entry="${CSS.escape(region || item)}"]` : undefined;
  const match = selector
    ? (box.querySelector<HTMLElement>(`[data-ag-day="${day}"] ${selector}`) ??
      box.querySelector<HTMLElement>(selector))
    : null;
  const targetDay = match?.closest<HTMLElement>("[data-ag-day]")?.dataset.agDay ?? day;
  const shown = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(targetDay)}"]`);
  const header = shown && box.clientWidth && dayVisible(box, shown) ? shown : alignDay(box, targetDay);
  if (!header || !match) return;
  const inset = parseFloat(box.style.scrollPaddingTop) || header.offsetHeight;
  const top = match.getBoundingClientRect().top - box.getBoundingClientRect().top;
  const limit = match.closest(".ag-anytime") ? (pinned?.offsetHeight ?? 0) : inset;
  if (top < limit || top + match.offsetHeight > box.clientHeight) box.scrollTop += top - limit - 12;
  box.scrollIntoView({ block: "nearest" });
  match.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
}
