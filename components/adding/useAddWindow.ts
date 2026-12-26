import { useRef } from "react";

export const firstField = (form: HTMLFormElement) =>
  form.querySelector<HTMLElement>("[data-first]") ?? form.querySelector("input")!;

export function useAddWindow(onClose: () => void) {
  const form = useRef<HTMLFormElement>(null);
  const finished = useRef(false);
  return {
    form,
    finish(act: () => void) {
      finished.current = true;
      form.current?.hidePopover();
      onClose();
      act();
    },
    closed(leave: () => void) {
      if (finished.current) return;
      onClose();
      leave();
    },
    focusFirst: () => firstField(form.current!).focus(),
  };
}
export type AddWindowState = ReturnType<typeof useAddWindow>;
