export const windowInFront = () => !!document.querySelector("dialog[open], :popover-open:not(.lit-feedback)");
export const dialogInFront = () => !!document.querySelector("dialog[open]");

export function staysOpenBehind(target: Element, window: Element | null = null) {
  const dialog = target.closest("dialog");
  return !!target.closest("[data-keeps-open]") || (!!dialog && !dialog.contains(window));
}
