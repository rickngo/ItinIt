"use client";

import { type ReactNode, type RefObject, type SubmitEvent, useLayoutEffect, useRef } from "react";
import { scrollIntoView } from "../hooks/drawn";
import { markedField } from "../fields/markField";
import { useListener } from "../hooks/useListener";
import { dialogInFront, staysOpenBehind } from "./openWindows";
import { useSteady } from "../hooks/useSteady";
import { Arrivals, useArrivals } from "./arrivals";
import { useTyping } from "./typing";
import { sure } from "@/lib/sure";

function useOpenedWindow(form: RefObject<HTMLFormElement | null>, errorId: string | undefined) {
  useLayoutEffect(() => {
    const element = sure(form.current);
    element.showPopover();
    const touch = window.matchMedia("(hover: none)").matches;
    const chosen = element.querySelector<HTMLElement>("[data-autofocus]");
    scrollIntoView(chosen);
    const first =
      element.querySelector<HTMLElement>("[aria-invalid=true]") ??
      chosen ??
      element.querySelector<HTMLElement>("input, select, textarea") ??
      element.querySelector<HTMLElement>("button");
    // Outside: The keyboard of a touch screen would cover the line.
    (markedField(element, errorId) ?? (touch ? element : first))?.focus({ preventScroll: true });
    const line = element.closest(".detail-line")?.querySelector<HTMLElement>("button");
    return () => {
      if (element.contains(document.activeElement)) line?.focus({ preventScroll: true });
    };
  }, [form, errorId]);
}

export function DetailWindow({
  label,
  dirty,
  error,
  errorId,
  action = "Done",
  leading,
  done,
  close,
  children,
}: {
  label: string;
  dirty: boolean;
  error?: ReactNode;
  errorId?: string;
  action?: string | null;
  leading?: ReactNode;
  done: (form: HTMLFormElement, leaving: boolean) => void | Promise<void>;
  close: () => void;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const arrivals = useArrivals();
  const answering = useRef(false);
  function finish(leaving: boolean) {
    if (answering.current) return;
    answering.current = true;
    void Promise.resolve(done(sure(form.current), leaving)).finally(() => (answering.current = false));
  }
  const latest = useSteady({ finish });
  function leave(target: EventTarget | null) {
    if (!(target instanceof Element) || sure(form.current).contains(target)) return;
    const own = sure(sure(form.current).closest(".detail-line")).querySelector("button");
    if (!own?.contains(target) && !staysOpenBehind(target) && !target.closest(".hint")) finish(true);
  }
  useListener("document", "pointerdown", (event) => leave(event.target), { capture: true });
  useListener("document", "keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || dialogInFront()) return;
    event.preventDefault();
    close();
  });
  useOpenedWindow(form, errorId);
  useTyping(dirty);
  return (
    <form
      ref={form}
      popover="manual"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="form detail-window"
      noValidate
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        arrivals.whenArrived(() => latest.finish(false));
      }}
      onBlur={(event) => leave(event.relatedTarget)}
    >
      <Arrivals value={arrivals}>{children}</Arrivals>
      {error && (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      )}
      {action && (
        <footer>
          {leading}
          <button className="primary" disabled={arrivals.waiting}>
            {action}
          </button>
        </footer>
      )}
    </form>
  );
}
