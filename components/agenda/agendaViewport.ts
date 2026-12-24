/** The heading of each day, which shows where its column starts. */
export const dayHeaders = (box: Element) => Array.from(box.querySelectorAll<HTMLElement>("[data-ag-header]"));

/** The day whose column starts closest to the left edge. */
export function nearestDay(box: HTMLElement) {
  const headers = dayHeaders(box);
  const distance = (h: HTMLElement) => Math.abs(h.offsetLeft - headers[0]!.offsetLeft - box.scrollLeft);
  return headers.length
    ? headers.reduce((a, b) => (distance(b) < distance(a) ? b : a)).dataset.agHeader
    : undefined;
}

/** How much of the calendar an open side panel hides. */
export function panelCover(box: HTMLElement) {
  const panel = box.closest(".activity-stage")?.querySelector(":scope > .activity-panel:not([hidden])");
  return panel ? Math.max(0, box.getBoundingClientRect().right - panel.getBoundingClientRect().left) : 0;
}

export function dayVisible(box: HTMLElement, header: HTMLElement) {
  const day = header.getBoundingClientRect();
  const { left } = box.getBoundingClientRect();
  const gutter = box.querySelector<HTMLElement>(".ag-gutter")?.offsetWidth ?? 0;
  return day.left >= left + gutter - 1 && day.right <= left + box.clientWidth - panelCover(box) + 1;
}
