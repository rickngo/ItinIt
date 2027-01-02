"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  use,
  useLayoutEffect,
  useRef,
} from "react";
import { LitFeedback } from "../feedback/LitFeedback";
import { useSteady } from "../ui/hooks/useSteady";
import { Arrivals, useArrivals } from "../ui/windows/arrivals";
import { connectMenu } from "../ui/windows/menu";
import { type AddWindowState, firstField } from "./useAddWindow";
import { sure } from "@/lib/sure";

function moveInList(event: KeyboardEvent<HTMLFormElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  const stops = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(".add-new, .add-saved + label input, .add-choice"),
  ];
  const at = stops.indexOf(event.target as HTMLElement);
  if (!step || at < 0) return;
  event.preventDefault();
  stops[at + step]?.focus();
}

function useShownAtOnce(form: RefObject<HTMLFormElement | null>, step: string) {
  const scrim = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const disconnect = connectMenu(sure(form.current));
    sure(scrim.current).showPopover();
    sure(form.current).showPopover();
    return disconnect;
  }, [form]);
  useLayoutEffect(() => {
    firstField(sure(form.current)).focus({ preventScroll: true });
  }, [form, step]);
  return scrim;
}

export function WindowForm({
  state,
  anchor,
  label,
  step = "",
  steady = false,
  error,
  errorId,
  other,
  footer,
  leave,
  submit,
  children,
}: {
  state: AddWindowState;
  anchor: string;
  label: string;
  step?: string;
  steady?: boolean;
  error: string;
  errorId?: string;
  other?: ReactNode;
  footer?: ReactNode;
  leave: () => void;
  submit: () => void;
  children: ReactNode;
}) {
  const { form } = state;
  const scrim = useShownAtOnce(form, step);
  const arrivals = useArrivals();
  const latest = useSteady({ submit });
  return (
    <>
      <div ref={scrim} popover="manual" className="add-scrim" aria-hidden="true" />
      <form
        ref={form}
        popover="manual"
        className="view-menu add-window"
        data-steady={steady}
        style={{ "--menu-anchor": anchor } as CSSProperties}
        role="group"
        aria-label={label}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          arrivals.whenArrived(latest.submit);
        }}
        onKeyDown={moveInList}
        onToggle={(event) => event.newState === "closed" && state.closed(leave)}
      >
        <Arrivals value={arrivals}>{children}</Arrivals>
        {error ? (
          <p id={errorId} className="error" role="alert">
            {error}
          </p>
        ) : (
          other && <div className="add-other">{other}</div>
        )}
        {footer && <div className="add-footer">{footer}</div>}
      </form>
      <LitFeedback covers="the phone’s header" />
    </>
  );
}

export function WindowActions({ words, openDetails }: { words: string; openDetails?: () => void }) {
  const { waiting, whenArrived } = use(Arrivals);
  const latest = useSteady({ openDetails });
  return (
    <footer>
      {openDetails && (
        <button
          type="button"
          className="outline-new"
          disabled={waiting}
          onClick={() => whenArrived(() => latest.openDetails?.())}
        >
          More details
        </button>
      )}
      <button className="primary" disabled={waiting}>
        {words}
      </button>
    </footer>
  );
}
