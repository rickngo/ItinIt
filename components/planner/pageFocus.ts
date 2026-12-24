// The parts of the page that take the keyboard next, found by what they are. Forms, rows and
// calendar cards are drawn by components that don't know each other, so refs can't reach them.

const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const named = (attribute: string, value: string) => `[data-${attribute}="${CSS.escape(value)}"]`;
const openVisit = ".visit-panel:not([hidden])";

/** The main button of a new visit. */
export const focusSave = () => find(openVisit + " > .form > footer .primary")?.focus();
export const focusNewName = () => find(openVisit + " .name-heading input")?.focus();
export const focusVisitField = () =>
  find(openVisit + " .name-heading input")?.focus() ?? find(openVisit + " .detail-box:enabled")?.focus();
export const focusResume = () => find(".resume-draft")?.focus();
export const focusLibraryType = () => find("#planning-sidebar .library-type")?.focus();

/** The journey's row in the Transport section, or the button that adds one. */
export function focusJourney(id?: string) {
  const row = id && find(".journeys.full " + named("journey", id));
  (row || find(".journeys.full .library-new"))?.focus();
}

/** The entry's card on the calendar, or the calendar when it is gone. */
export function focusCard(id: string) {
  const card = find(`.ag-board ${named("ag-entry", id)} .ag-event-title`);
  (card ?? find(".ag-scroll"))?.focus({ preventScroll: true });
}

/** A saved activity's row, by its name or by the button or visit that opened the form. */
export function focusActivity(id: string, visitId?: string) {
  const row = named("activity", id);
  const target = visitId ? named("occurrence", visitId) + " .idea-card" : row + " .library-schedule";
  find(`${row} .activity-title, ${target}`)?.focus();
}

/** The date or stay in the Stays section that opened a form. */
export type StayTrigger = { button: HTMLButtonElement; day?: string; stay?: string };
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
  // Resizing around the form can draw the clicked date again.
  const stay = trigger?.stay ? named("stay", trigger.stay) + " " : "";
  const date =
    trigger?.day && document.querySelector<HTMLButtonElement>(stay + named("night", trigger.day) + " button");
  const button = date || trigger?.button;
  if (button?.isConnected && !button.disabled) button.focus();
  else find(".hotel-library .search-input input")?.focus();
}

/** Where the keyboard was before a panel opened, or the open tab when that is gone. */
export function focusBefore(before: HTMLElement | null) {
  if (document.activeElement !== document.body) return;
  const entry = before?.closest<HTMLElement>("[data-ag-entry]")?.dataset.agEntry;
  const target = before?.isConnected ? before : entry && find(named("ag-entry", entry) + " button");
  (target || find("[role=tab][aria-selected=true]"))?.focus({ preventScroll: true });
}

/** Presses the open panel's own close button, unless something in front of it is open. */
export function closeOpenPanel() {
  if (find("dialog[open], :popover-open")) return;
  find('.activity-panel:not([hidden]) [aria-label="Close panel"]:enabled')?.click();
}
