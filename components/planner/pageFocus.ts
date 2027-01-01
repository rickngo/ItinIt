import type { ActivityId, TransportId, ItemId } from "@/lib/model";
const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const named = (attribute: string, value: string) => `[data-${attribute}="${CSS.escape(value)}"]`;
const openVisit = ".visit-panel:not([hidden])";

export const focusSave = () => find(openVisit + " > .form > footer .primary")?.focus();
export const focusNewName = () => find(openVisit + " .name-heading input")?.focus();
export const focusVisitField = () =>
  find(openVisit + " .name-heading input")?.focus() ?? find(openVisit + " .detail-box:enabled")?.focus();
export const detailWindowOpen = () => !!find(openVisit + " .detail-window");
export const focusResume = () => find(".resume-draft")?.focus();
export const focusLibraryType = () => find("#planning-sidebar .library-type")?.focus();

export function focusTransport(id?: TransportId) {
  const row = id && find(".transport-list.full " + named("transport", id));
  (row || find(".transport-list.full .library-new"))?.focus();
}

export function focusCard(id: ItemId, night?: string) {
  const place = night ? named("ag-overnight", night) : "";
  const card = find(`.ag-board ${place} ${named("ag-item", id)} :is(.ag-event-title, .ag-chip-title)`);
  (card ?? find(".ag-scroll"))?.focus({ preventScroll: true });
}

export function focusActivity(id: ActivityId, visitId?: ItemId) {
  const row = named("activity", id);
  const target = visitId ? named("occurrence", visitId) + " .idea-card" : row + " .library-schedule";
  find(`${row} .activity-title, ${target}`)?.focus();
}

export type StayTrigger = { button?: HTMLButtonElement; day?: string; stay?: string };
export function stayTrigger(target: Element): StayTrigger | undefined {
  const button = target.closest("button");
  if (!button || button.closest(".stay-comparison")) return;
  return {
    button,
    day: button.closest<HTMLElement>("[data-night]")?.dataset.night,
    stay: button.closest<HTMLElement>("[data-stay]")?.dataset.stay,
  };
}
export function focusStay(trigger: StayTrigger | undefined) {
  const button = (place: string) => document.querySelector<HTMLButtonElement>(place + " button");
  const stay = trigger?.stay && named("stay", trigger.stay);
  // Resizing around the form can draw the clicked date again.
  const date = trigger?.day && button((stay ? stay + " " : "") + named("night", trigger.day));
  const target = (trigger?.button?.isConnected && trigger.button) || date || (stay ? button(stay) : null);
  if (target?.isConnected && !target.disabled) target.focus();
  else find(".place-to-stay-library .search-input input")?.focus();
}

/** A browser only takes the focus from what is hidden or switched off when it draws the next frame. */
export function focusIsLost() {
  const active = document.activeElement;
  return !active || active === document.body || active.matches(":disabled, [hidden] *, [inert] *");
}

export function focusBefore(before: HTMLElement | null) {
  if (!focusIsLost()) return;
  const card = before?.closest<HTMLElement>("[data-ag-item]")?.dataset.agItem;
  const target = before?.isConnected ? before : card && find(named("ag-item", card) + " button");
  (target || find("[role=tab][aria-selected=true]"))?.focus({ preventScroll: true });
}
