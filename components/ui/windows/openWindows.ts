export const windowInFront = () => !!document.querySelector("dialog[open], :popover-open");
export const dialogInFront = () => !!document.querySelector("dialog[open]");

/** What is open stays as it is while somebody reports it, and while a dialog lies over it. */
export function staysOpenBehind(target: Element, window: Element | null = null) {
  const dialog = target.closest("dialog");
  return !!target.closest("[data-keeps-open]") || (!!dialog && !dialog.contains(window));
}
