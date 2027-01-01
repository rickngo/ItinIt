"use client";

import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  createContext,
  use,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Check, ChevronRight, type LucideIcon, Plus, Trash2 } from "lucide-react";
import { useAnchor } from "../hooks/useAnchor";
import { scrollIntoView } from "../hooks/drawn";
import { markedField } from "../fields/markField";
import { useListener } from "../hooks/useListener";
import { dialogInFront, staysOpenBehind } from "./openWindows";
import { sure } from "@/lib/sure";

export const Typing = createContext<(typing: boolean) => void>(() => {});

export const AllSaved = createContext(false);

function useSavedMark(value: string, expanded: boolean) {
  const settled = use(AllSaved);
  const [last, keep] = useState({ value, opened: expanded, marks: 0 });
  if (expanded && !last.opened) keep({ ...last, opened: true });
  else if (settled && !expanded && last.value !== value)
    keep({ value, opened: false, marks: last.marks + Number(last.opened) });
  return last.marks;
}

export function useTyping(dirty: boolean) {
  const tell = use(Typing);
  // Back can come right after a key, and has to know of it by then.
  useLayoutEffect(() => {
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
  const open = sure(event.currentTarget.closest(".detail-line")).querySelector<HTMLFormElement>(
    ".detail-window",
  );
  if (open) open.requestSubmit();
  else onOpen();
};

export function DetailLine({
  label,
  icon,
  title,
  text,
  warning,
  prompt,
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
  prompt?: string;
  end?: ReactNode;
  expanded: boolean;
  disabled?: boolean;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  const value = [title, text, warning].filter(Boolean).join(", ");
  const marks = useSavedMark(value, expanded);
  return (
    <div className="detail-line" style={anchor} data-two={!!prompt || (!!title && !!text)}>
      <span key={marks} className="detail-icon">
        {icon}
        {marks > 0 && <Check className="detail-saved" size={16} aria-hidden="true" />}
      </span>
      <button
        type="button"
        className="detail-box"
        aria-label={value ? label + ": " + value : "Add " + label.toLowerCase()}
        aria-description={prompt}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        disabled={disabled}
        onClick={pressed(onOpen)}
      >
        {title && <strong>{title}</strong>}
        {text && <span>{[text, prompt].filter(Boolean).join(" · ")}</span>}
        {warning && <span className="booking-warning">{warning}</span>}
        {!value && <span className="detail-empty">Add {label.toLowerCase()}</span>}
        {!text && prompt && <span className="detail-prompt">{prompt}</span>}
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
    anchor?: string;
    onPointerDown?: () => void;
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
            style={{ anchorName: add.anchor } as CSSProperties}
            aria-label={add.label}
            data-hint={add.label}
            aria-haspopup={add.expanded === undefined ? undefined : "dialog"}
            aria-expanded={add.expanded}
            disabled={add.disabled}
            onPointerDown={add.onPointerDown}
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
    // On a touch screen the keyboard would cover the line.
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
  done,
  close,
  children,
}: {
  label: string;
  dirty: boolean;
  error?: ReactNode;
  errorId?: string;
  action?: string | null;
  done: (form: HTMLFormElement, leaving: boolean) => void | Promise<void>;
  close: () => void;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const answering = useRef(false);
  function finish(leaving: boolean) {
    if (answering.current) return;
    answering.current = true;
    void Promise.resolve(done(sure(form.current), leaving)).finally(() => (answering.current = false));
  }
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
        finish(false);
      }}
      onBlur={(event) => leave(event.relatedTarget)}
    >
      {children}
      {error && (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      )}
      {action && (
        <footer>
          <button className="primary">{action}</button>
        </footer>
      )}
    </form>
  );
}
