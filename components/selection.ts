import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { Trip } from "@/lib/model";
import type { GroupAction } from "@/lib/planning";

export type Task = GroupAction["kind"] | "edit";
export type Selection = ReturnType<typeof useSelection>;

export function useSelection(trip: Trip, start: () => void) {
  const [chosen, setChosen] = useState<string[]>();
  const [anchor, setAnchor] = useState<string>();
  const [review, setReview] = useState<{ task: Task; base: Trip; error?: string; conflict?: boolean }>();
  const active = !!chosen;
  const ids = chosen ?? [];
  // Wait for React to remove the review dialog before handing focus back.
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active && document.activeElement === document.body) {
      document
        .querySelector<HTMLButtonElement>(
          ".collection-view .select-plans, .itinerary:not([hidden]) .select-plans",
        )
        ?.focus();
    }
    wasActive.current = active;
  }, [active]);

  function cancel() {
    setChosen(undefined);
    setAnchor(undefined);
    setReview(undefined);
  }
  useEffect(() => {
    if (!active || review) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open], .ag-suggestions")
      )
        return;
      cancel();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [active, review]);
  function begin() {
    start();
    setAnchor(undefined);
    setChosen([]);
  }
  function pick(id: string, event: MouseEvent | ReactKeyboardEvent, order: string[]) {
    if (!active && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      setAnchor(id);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!active) start();
    const from = anchor ? order.indexOf(anchor) : -1;
    const to = order.indexOf(id);
    if (event.shiftKey && from >= 0 && to >= 0) {
      setChosen([...new Set([...ids, ...order.slice(Math.min(from, to), Math.max(from, to) + 1)])]);
    } else {
      setAnchor(id);
      setChosen(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
    }
  }
  function handlers(id: string, order: () => string[]) {
    const click = (event: MouseEvent) => pick(id, event, event.shiftKey ? order() : []);
    return {
      onClickCapture: click,
      // On macOS Ctrl-click emits contextmenu with the primary button
      // in place of click. Leave ordinary secondary clicks alone.
      onContextMenuCapture: (event: MouseEvent) => {
        if (event.ctrlKey && event.button === 0) click(event);
      },
    };
  }
  return {
    handlers,
    active,
    ids,
    begin,
    pick,
    cancel,
    review,
    close: () => setReview(undefined),
    failure: (error?: string, conflict?: boolean) =>
      setReview((prev) => prev && { ...prev, error, conflict }),
    open: (task: Task) => setReview({ task, base: trip }),
    selectAll: (order: string[]) => {
      setChosen(order);
      setAnchor(undefined);
    },
  };
}
