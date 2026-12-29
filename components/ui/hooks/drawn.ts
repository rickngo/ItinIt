export function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}

export function showPopover(element: HTMLElement | null) {
  element?.showPopover();
}

/** Without this, a browser can’t place a window beside its button. */
export const hasAnchors = typeof CSS === "undefined" || CSS.supports("anchor-name", "--a");
