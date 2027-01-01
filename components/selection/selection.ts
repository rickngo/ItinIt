import { type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, useState } from "react";
import { flushSync } from "react-dom";
import type { SelectedId, Trip } from "@/lib/model";
import type { GroupAction } from "@/lib/planning";
import { useEscape } from "../ui/hooks/useListener";
import { useSteady } from "../ui/hooks/useSteady";

export type Task = GroupAction["kind"] | "edit";
export type Selection = ReturnType<typeof useSelection>;

const selectButton = ".section-view .select-plans, .itinerary:not([hidden]) .select-plans";

export function useSelection(trip: Trip, start: () => void) {
  const [chosen, setChosen] = useState<SelectedId[]>();
  const [anchor, setAnchor] = useState<SelectedId>();
  const [review, setReview] = useState<{
    task: Task;
    ids: SelectedId[];
    base: Trip;
    error?: string;
    conflict?: boolean;
  }>();
  const active = !!chosen;
  const ids = chosen ?? [];

  function cancel() {
    setChosen(undefined);
    setAnchor(undefined);
    setReview(undefined);
  }
  function finish() {
    flushSync(cancel);
    if (document.activeElement === document.body)
      document.querySelector<HTMLButtonElement>(selectButton)?.focus();
  }
  useEscape(finish, active && !review, "window");
  function begin() {
    start();
    setAnchor(undefined);
    setChosen([]);
  }
  function pick(id: SelectedId, event: MouseEvent | ReactKeyboardEvent, order: SelectedId[]) {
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
  const { picked } = useSteady({ picked: pick });
  function handlers(id: SelectedId, order: () => SelectedId[]) {
    const click = (event: MouseEvent) => picked(id, event, event.shiftKey ? order() : []);
    return {
      onClickCapture: click,
      // Outside: On a Mac, Ctrl-click opens the context menu instead of clicking.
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
    finish,
    review,
    close: () => setReview(undefined),
    failure: (error?: string, conflict?: boolean) =>
      setReview((prev) => prev && { ...prev, error, conflict }),
    open: (task: Task, reviewed = ids) => {
      if (!active) start();
      setReview({ task, ids: reviewed, base: trip });
    },
    selectAll: (order: SelectedId[]) => {
      setChosen(order);
      setAnchor(undefined);
    },
  };
}

export function selectionWithin(selection: Selection, shown: SelectedId[]): Selection {
  const visible = new Set(shown);
  const ids = selection.ids.filter((id) => visible.has(id));
  if (ids.length === selection.ids.length) return selection;
  return {
    ...selection,
    ids,
    open: (task, reviewed = ids) => {
      selection.selectAll(ids);
      selection.open(task, reviewed);
    },
  };
}
