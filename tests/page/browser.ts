// What a browser has and jsdom lacks. The stand-ins do what the app relies on and draw nothing.
import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import WebSocket from "ws";

// jsdom's own would refuse the made-up cloud's messages.
Object.assign(globalThis, { WebSocket });
configure({ asyncUtilTimeout: 5000, getElementError: (text) => Error(text?.slice(0, 600)) });

/** The size of the window. Page tests see a desktop, unless they ask for something else. */
export function resize(width: number, height = 900) {
  Object.assign(window, { innerWidth: width, innerHeight: height });
  window.dispatchEvent(new Event("resize"));
}

// Without this, a drag would have no position.
Object.assign(window, { DragEvent: class DragEvent extends MouseEvent {} });

class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.assign(window, {
  ResizeObserver: Observer,
  IntersectionObserver: Observer,
  scrollTo() {},
  matchMedia(query: string) {
    const [, side, size] = /\((min|max)-width: ?(\d+)px\)/.exec(query) ?? [];
    const matches = side === "min" ? innerWidth >= +size! : side === "max" ? innerWidth <= +size! : false;
    return Object.assign(new EventTarget(), { matches, media: query });
  },
});
Object.defineProperty(document.documentElement, "clientWidth", { get: () => innerWidth });
Object.assign(document, { elementFromPoint: () => null });
Object.assign(Element.prototype, {
  scrollIntoView() {},
  scrollTo() {},
  setPointerCapture() {},
  releasePointerCapture() {},
  getAnimations: () => [],
  animate: () => ({ finished: Promise.resolve(), cancel() {}, addEventListener() {} }),
});

// Pop-ups. jsdom hides them, and knows the selector but never matches it.
const open = "data-popover-open";
const style = document.createElement("style");
style.textContent = `[${open}] { display: block }`;
document.head.append(style);
const known = (selector: string) => selector.replaceAll(":popover-open", `[${open}]`);
for (const name of ["matches", "closest", "querySelector", "querySelectorAll"] as const)
  for (const { prototype } of [Element, Document]) {
    const real = (prototype as Element)[name] as ((selector: string) => unknown) | undefined;
    if (real)
      Object.assign(prototype, {
        [name](this: Element, selector: string) {
          return real.call(this, known(selector));
        },
      });
  }
// What had the focus before a pop-up or dialog took it.
const before = new WeakMap<Element, Element | null>();
const giveBack = (closed: Element) => (before.get(closed) as HTMLElement | null)?.focus();
function show(popup: Element, shown: boolean) {
  if (popup.hasAttribute(open) === shown) return;
  if (shown) before.set(popup, document.activeElement);
  else if (popup.contains(document.activeElement)) giveBack(popup);
  if (shown && popup.getAttribute("popover") === "auto")
    for (const other of document.querySelectorAll(`[popover=auto][${open}]`))
      if (!other.contains(popup)) show(other, false);
  const state = { oldState: shown ? "closed" : "open", newState: shown ? "open" : "closed" };
  popup.dispatchEvent(Object.assign(new Event("beforetoggle"), state));
  popup.toggleAttribute(open, shown);
  if (shown) popup.querySelector<HTMLElement>("[autofocus]")?.focus();
  popup.dispatchEvent(Object.assign(new Event("toggle"), state));
}
const invoker = (target: EventTarget | null) => (target as Element | null)?.closest?.("[popovertarget]");
Object.assign(HTMLElement.prototype, {
  showPopover(this: HTMLElement) {
    show(this, true);
  },
  hidePopover(this: HTMLElement) {
    show(this, false);
  },
  togglePopover(this: HTMLElement) {
    show(this, !this.hasAttribute(open));
  },
});
document.addEventListener("click", ({ target, defaultPrevented }) => {
  const button = invoker(target);
  const popup = button && document.getElementById(button.getAttribute("popovertarget")!);
  if (popup && !defaultPrevented) show(popup, !popup.hasAttribute(open));
});
document.addEventListener("pointerdown", ({ target }) => {
  const own = invoker(target)?.getAttribute("popovertarget");
  for (const popup of document.querySelectorAll(`[popover=auto][${open}]`))
    if (popup.id !== own && !popup.contains(target as Node)) show(popup, false);
});

// Modal dialogs.
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    before.set(this, document.activeElement);
    this.open = true;
    this.querySelector<HTMLElement>("button, input, select, textarea, a[href]")?.focus();
  },
  close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    giveBack(this);
    this.dispatchEvent(new Event("close"));
  },
});
// Escape closes the last thing opened, unless the page used the key.
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  const popup = [...document.querySelectorAll(`[popover=auto][${open}]`)].at(-1);
  if (popup) return show(popup, false);
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1) as HTMLDialogElement | undefined;
  if (dialog?.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close();
});

beforeEach(() => resize(1440));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});
