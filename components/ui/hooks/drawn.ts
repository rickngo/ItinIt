export function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}

export function showPopover(element: HTMLElement | null) {
  element?.showPopover();
}
