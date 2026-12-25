"use client";

import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ChevronRight, type LucideIcon, Plus, Trash2 } from "lucide-react";
import { useAnchor } from "../hooks/useAnchor";
import { useListener } from "../hooks/useListener";

export const Typing = createContext<(typing: boolean) => void>(() => {});

export function useTyping(dirty: boolean) {
  const tell = use(Typing);
  useEffect(() => {
    if (!dirty) return;
    tell(true);
    return () => tell(false);
  }, [dirty, tell]);
}

export type OpenWindow<Name extends string> = {
  name?: Name;
  open: (name: Name) => void;
  close: () => void;
};

export function useOpenWindow<Name extends string>(first?: Name, closed?: () => void): OpenWindow<Name> {
  const [name, show] = useState(first);
  // Also right between a click elsewhere, which closes one, and what the click opens.
  const now = useRef(first);
  const change = (next?: Name) => {
    now.current = next;
    show(next);
  };
  return {
    name,
    open: (next) => {
      if (!now.current) change(next);
    },
    close: () => {
      change();
      closed?.();
    },
  };
}

const pressed = (onOpen: () => void) => (event: MouseEvent<HTMLElement>) => {
  const open = event.currentTarget.closest(".detail-line")!.querySelector<HTMLFormElement>(".detail-window");
  if (open) open.requestSubmit();
  else onOpen();
};

export function DetailLine({
  label,
  icon,
  title,
  text,
  warning,
  end,
  expanded,
  disabled,
  onOpen,
  children,
}: {
  label: string;
  icon: ReactNode;
  title?: string;
  text?: string;
  warning?: string;
  end?: ReactNode;
  expanded: boolean;
  disabled?: boolean;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  const value = [title, text, warning].filter(Boolean).join(", ");
  return (
    <div className="detail-line" style={anchor} data-two={!!title && !!text}>
      <span className="detail-icon">{icon}</span>
      <button
        type="button"
        className="detail-box"
        aria-label={value ? label + ": " + value : "Add " + label.toLowerCase()}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        disabled={disabled}
        onClick={pressed(onOpen)}
      >
        {title && <strong>{title}</strong>}
        {text && <span>{text}</span>}
        {warning && <span className="booking-warning">{warning}</span>}
        {!value && <span className="detail-empty">Add {label.toLowerCase()}</span>}
      </button>
      {end && <span className="detail-end">{end}</span>}
      {children}
    </div>
  );
}

export function BackLine({
  label,
  icon,
  title,
  text,
  open,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  text: string;
  open: () => void;
}) {
  return (
    <div className="detail-line" data-two="true">
      <span className="detail-icon">{icon}</span>
      <button type="button" className="detail-box" aria-label={label + ": " + title} onClick={open}>
        <strong>{title}</strong>
        <span>{text}</span>
      </button>
      <span className="detail-end detail-more">
        <ChevronRight size={18} aria-hidden="true" />
      </span>
    </div>
  );
}

export function ListHeading({
  words,
  add,
  children,
}: {
  words: string;
  add?: {
    label: string;
    expanded?: boolean;
    disabled: boolean;
    onClick: () => void;
  };
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  return (
    <div className="detail-line" style={anchor}>
      <h3>{words}</h3>
      {add && (
        <span className="detail-end">
          <button
            type="button"
            className="icon"
            aria-label={add.label}
            data-hint={add.label}
            aria-haspopup={add.expanded === undefined ? undefined : "dialog"}
            aria-expanded={add.expanded}
            disabled={add.disabled}
            onClick={pressed(add.onClick)}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </span>
      )}
      {children}
    </div>
  );
}

export function DetailAction({
  icon: Icon,
  danger,
  disabled,
  expanded,
  onClick,
  words,
  children,
}: {
  icon: LucideIcon;
  danger?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  onClick: () => void;
  words: string;
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  return (
    <div className="detail-line" style={anchor}>
      <button
        type="button"
        className={"detail-action" + (danger ? " danger" : "")}
        aria-haspopup={expanded === undefined ? undefined : "dialog"}
        aria-expanded={expanded}
        disabled={disabled}
        onClick={pressed(onClick)}
      >
        <Icon size={16} aria-hidden="true" />
        {words}
      </button>
      {children}
    </div>
  );
}

export function RemoveLine({
  words,
  disabled,
  remove,
}: {
  words: string;
  disabled: boolean;
  remove: () => void;
}) {
  return (
    <div className="detail-actions">
      <hr />
      <DetailAction icon={Trash2} danger words={words} disabled={disabled} onClick={remove} />
    </div>
  );
}

/** Opens the window at its first field. Closing gives the focus back to its line. */
function useOpenedWindow(form: RefObject<HTMLFormElement | null>) {
  useLayoutEffect(() => {
    const element = form.current!;
    element.showPopover();
    const touch = window.matchMedia("(hover: none)").matches;
    const first =
      element.querySelector<HTMLElement>("[aria-invalid=true]") ??
      element.querySelector<HTMLElement>("[data-autofocus]") ??
      element.querySelector<HTMLElement>("input, select, textarea") ??
      element.querySelector<HTMLElement>("button");
    // On a touch screen the keyboard would cover the line.
    (touch ? element : first)?.focus({ preventScroll: true });
    const line = element.closest(".detail-line")?.querySelector<HTMLElement>("button");
    return () => {
      if (element.contains(document.activeElement)) line?.focus({ preventScroll: true });
    };
  }, [form]);
}

export function DetailWindow({
  label,
  dirty,
  error,
  errorId,
  done,
  close,
  children,
}: {
  label: string;
  dirty: boolean;
  error?: ReactNode;
  errorId?: string;
  done: (form: HTMLFormElement, leaving: boolean) => void | Promise<void>;
  close: () => void;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const answering = useRef(false);
  function finish(leaving: boolean) {
    if (answering.current) return;
    answering.current = true;
    void Promise.resolve(done(form.current!, leaving)).finally(() => (answering.current = false));
  }
  function leave(target: EventTarget | null) {
    if (!(target instanceof Element) || form.current!.contains(target)) return;
    // Its own line closes it with a click. A question in front of it is still about it.
    const own = form.current!.closest(".detail-line")!.querySelector("button");
    if (!own?.contains(target) && !target.closest("dialog, .hint")) finish(true);
  }
  useListener("document", "pointerdown", (event) => leave(event.target), { capture: true });
  useOpenedWindow(form);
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
        finish(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if ((event.target as Element).closest("dialog")) return;
        event.preventDefault();
        close();
      }}
      onBlur={(event) => leave(event.relatedTarget)}
    >
      {children}
      {error && (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      )}
      <footer>
        <button className="primary">Done</button>
      </footer>
    </form>
  );
}
