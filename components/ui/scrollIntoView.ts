/** As a ref, it shows an element as soon as it is drawn. */
export function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}
