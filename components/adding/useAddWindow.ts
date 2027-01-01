import { useRef } from "react";
import { sure } from "@/lib/sure";

export const firstField = (form: HTMLFormElement) =>
  form.querySelector<HTMLElement>("[data-first]") ?? sure(form.querySelector("input"));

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
    focusFirst: () => firstField(sure(form.current)).focus(),
  };
}
export type AddWindowState = ReturnType<typeof useAddWindow>;
