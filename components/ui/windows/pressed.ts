import type { MouseEvent } from "react";
import { sure } from "@/lib/sure";

export const pressed = (onOpen: () => void) => (event: MouseEvent<HTMLElement>) => {
  const open = sure(event.currentTarget.closest(".detail-line")).querySelector<HTMLFormElement>(
    ".detail-window",
  );
  if (open) open.requestSubmit();
  else onOpen();
};
