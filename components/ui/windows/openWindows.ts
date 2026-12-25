export const windowInFront = () => !!document.querySelector("dialog[open], :popover-open");
export const dialogInFront = () => !!document.querySelector("dialog[open]");
