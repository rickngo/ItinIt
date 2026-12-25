/** Whether a dialog, menu or window is in front of the page, which then gets Escape first. */
export const windowInFront = () => !!document.querySelector("dialog[open], :popover-open");
export const dialogInFront = () => !!document.querySelector("dialog[open]");
