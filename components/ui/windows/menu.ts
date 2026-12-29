import { staysOpenBehind } from "./openWindows";

type CloseWatcher = { onclose: () => void; destroy: () => void };
declare global {
  interface Window {
    CloseWatcher?: new () => CloseWatcher;
  }
}

const shown = new Set<HTMLElement>();
export const openMenus = () => [...shown];

const opens = (target: Element, menu: HTMLElement) =>
  !!menu.id && !!target.closest(`[popovertarget="${CSS.escape(menu.id)}"]`);
const behindDialog = (menu: HTMLElement) =>
  [...document.querySelectorAll("dialog[open]")].some((dialog) => !dialog.contains(menu));

/**
 * Closes a `manual` pop-up as the browser closes an `auto` one: on a press elsewhere, on Escape, on the
 * phone's back gesture and when another one opens. A browser also closes every `auto` one behind a dialog.
 */
export function connectMenu(menu: HTMLElement) {
  let opener: HTMLElement | null = null;
  let back: CloseWatcher | undefined;
  let pressedBeside = false;
  const beside = ({ target }: Event) =>
    target instanceof Element &&
    !menu.contains(target) &&
    !opens(target, menu) &&
    !staysOpenBehind(target, menu);
  const press = (event: Event) => {
    pressedBeside = beside(event);
  };
  const release = (event: Event) => {
    if (pressedBeside && beside(event)) menu.hidePopover();
    pressedBeside = false;
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || behindDialog(menu)) return;
    event.preventDefault();
    menu.hidePopover();
  };
  function stop() {
    shown.delete(menu);
    back?.destroy();
    window.removeEventListener("pointerdown", press, true);
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("keydown", escape);
  }
  function toggle({ newState, target }: ToggleEvent) {
    if (target !== menu) return;
    if (newState === "closed") {
      stop();
      if (menu.contains(document.activeElement)) opener?.focus({ preventScroll: true });
      return;
    }
    for (const other of openMenus()) if (!other.contains(menu)) other.hidePopover();
    opener = document.activeElement as HTMLElement | null;
    pressedBeside = false;
    shown.add(menu);
    if (window.CloseWatcher) {
      back = new window.CloseWatcher();
      back.onclose = () => menu.hidePopover();
    }
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("keydown", escape);
  }
  menu.addEventListener("beforetoggle", toggle);
  return () => {
    menu.removeEventListener("beforetoggle", toggle);
    stop();
  };
}

/** For the `ref` of a `manual` pop-up. */
export const menuRef = (menu: HTMLElement | null) => (menu ? connectMenu(menu) : undefined);
