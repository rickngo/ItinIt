import { type PointerEvent, useCallback, useRef, useState } from "react";
import { useEscape, useOutsidePress } from "../../ui/hooks/useListener";
import { useTimer } from "../../ui/hooks/useTimer";
import { useLiftScroll } from "../dragging/useLiftScroll";

const hoverDelay = 240;

/** Lifts a parent's heading over its first visit when there is no room above it. */
export function usePeek({
  space,
  expanded,
  dragging,
}: {
  space: number;
  expanded: boolean;
  dragging: boolean;
}) {
  const heading = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [measured, setMeasured] = useState(0);
  const [mode, setMode] = useState<"closed" | "preview" | "pinned">("closed");
  const hover = useTimer();
  const suppressFocus = useRef(false);
  const dismissedOnEdge = useRef(false);
  const empty = !Number.isFinite(space);
  const collapsed = !empty && space < measured + 3;
  const lifted = collapsed && !dragging && (mode !== "closed" || expanded);
  useLiftScroll(heading, edge, mode === "pinned" && collapsed);

  const headingRef = useCallback((node: HTMLDivElement | null) => {
    heading.current = node;
    if (!node) return;
    const content = node.firstElementChild as HTMLElement;
    const measure = () => setMeasured(content.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => {
      heading.current = null;
      observer.disconnect();
    };
  }, []);

  function preview() {
    if (collapsed && !dragging && !suppressFocus.current)
      setMode((current) => (current === "closed" ? "preview" : current));
  }
  function approach(event: PointerEvent) {
    if (event.pointerType !== "mouse" || mode !== "closed" || !collapsed || dragging) return;
    if (!hover.running()) hover.start(preview, hoverDelay);
  }
  function onCard(target: EventTarget | null) {
    return (
      target instanceof Node &&
      (target === edge.current?.parentElement ||
        !!edge.current?.contains(target) ||
        !!heading.current?.contains(target))
    );
  }
  function leave(event: PointerEvent) {
    if (onCard(event.relatedTarget)) return;
    hover.stop();
    if (!expanded) setMode((current) => (current === "preview" ? "closed" : current));
  }
  function dismiss(focus: boolean) {
    hover.stop();
    dismissedOnEdge.current = edge.current?.matches(":hover") ?? false;
    setMode("closed");
    if (focus) {
      suppressFocus.current = true;
      button.current?.focus({ preventScroll: true });
      suppressFocus.current = false;
    }
  }
  const alone = lifted && !expanded;
  useEscape(() => dismiss(true), alone);
  useOutsidePress(
    (target) => !!heading.current?.contains(target) || !!edge.current?.contains(target),
    () => dismiss(false),
    { active: alone, focus: true },
  );

  return {
    empty,
    measured,
    collapsed,
    lifted,
    button,
    preview,
    pin: () => setMode("pinned"),
    toggle: () => {
      if (!collapsed) return;
      if (mode === "pinned") dismiss(true);
      else setMode("pinned");
    },
    card: {
      onPointerMove: (event: PointerEvent) => {
        if (event.target === event.currentTarget) approach(event);
      },
      onPointerOut: (event: PointerEvent) => {
        if (event.target === event.currentTarget) leave(event);
      },
    },
    edge: {
      ref: edge,
      onPointerMove: (event: PointerEvent) => {
        // Layout changes under a stationary pointer must not reopen a dismissed peek.
        if (dismissedOnEdge.current) return;
        if (event.pointerType === "mouse" && button.current?.contains(event.target as Node)) preview();
        else approach(event);
      },
      onPointerLeave: (event: PointerEvent) => {
        dismissedOnEdge.current = false;
        leave(event);
      },
    },
    heading: { ref: headingRef, onPointerLeave: leave },
  };
}
export type Peek = ReturnType<typeof usePeek>;
