"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
} from "react";
import { useEscapeFirst, useOutsidePress } from "../hooks/useListener";
import { sure } from "@/lib/sure";

const choicesIn = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>("button:enabled")];

function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  const choices = choicesIn(event.currentTarget);
  const at = choices.indexOf(event.target as HTMLElement);
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  choices.at(to % choices.length)?.focus();
}

function useShown(menu: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const element = sure(menu.current);
    const before = document.activeElement as HTMLElement | null;
    element.showPopover();
    choicesIn(element)[0]?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, [menu]);
}

export function MenuPoint({
  anchor,
  at,
  fixed,
}: {
  anchor: string;
  at: { left: number; top: number };
  fixed?: boolean;
}) {
  return (
    <span
      className="menu-point"
      data-opens={anchor}
      data-fixed={fixed}
      style={{ ...at, anchorName: anchor }}
    />
  );
}

/** Opens at a point instead of below a button. A Mac opens it before the press ends, which would close an `auto` pop-up. */
export function ContextMenu({
  label,
  anchor,
  close,
  children,
}: {
  label: string;
  anchor: string;
  close: () => void;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useEscapeFirst(close, true);
  useOutsidePress((target) => !!menu.current?.contains(target), close, { focus: true, capture: true });
  // Last, because giving the focus back would count as a press outside.
  useShown(menu);
  return (
    <div
      ref={menu}
      id={anchor}
      popover="manual"
      className="view-menu pill-choices context-menu"
      style={{ "--menu-anchor": anchor } as CSSProperties}
      role="group"
      aria-label={label}
      onKeyDown={moveInMenu}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>
  );
}
