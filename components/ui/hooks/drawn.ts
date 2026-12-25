/** Used as a ref, these run as soon as the element is drawn. */
export function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}

export function showPopover(element: HTMLElement | null) {
  element?.showPopover();
}
