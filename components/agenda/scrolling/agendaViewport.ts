import { firstOf } from "@/lib/sure";
export const dayHeaders = (box: Element) => Array.from(box.querySelectorAll<HTMLElement>("[data-ag-header]"));

export function nearestDay(box: HTMLElement) {
  const headers = dayHeaders(box);
  const distance = (h: HTMLElement) => Math.abs(h.offsetLeft - firstOf(headers).offsetLeft - box.scrollLeft);
  return headers.length
    ? headers.reduce((a, b) => (distance(b) < distance(a) ? b : a)).dataset.agHeader
    : undefined;
}

export function panelCover(box: HTMLElement) {
  const panel = box.closest(".activity-stage")?.querySelector(":scope > .activity-panel:not([hidden])");
  return panel ? Math.max(0, box.getBoundingClientRect().right - panel.getBoundingClientRect().left) : 0;
}

export function dayVisible(box: HTMLElement, header: HTMLElement) {
  const day = header.getBoundingClientRect();
  const { left } = box.getBoundingClientRect();
  return day.left >= left + gutterWidth(box) - 1 && day.right <= left + box.clientWidth - panelCover(box) + 1;
}

export function daysShown(box: HTMLElement) {
  const left = box.getBoundingClientRect().left + gutterWidth(box);
  const right = box.getBoundingClientRect().left + box.clientWidth;
  return dayHeaders(box).flatMap((header) => {
    const day = header.getBoundingClientRect();
    const middle = (day.left + day.right) / 2;
    return left < middle && middle < right ? (header.dataset.agHeader ?? []) : [];
  });
}

export const gutterWidth = (box: HTMLElement) =>
  box.querySelector<HTMLElement>(".ag-gutter")?.offsetWidth ?? 0;
