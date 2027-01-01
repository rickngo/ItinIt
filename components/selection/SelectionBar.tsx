"use client";

import { type SelectedId } from "@/lib/model";
import { CalendarArrowRight, Clock3, Copy, Pencil, SquareDashedMousePointer, Trash2 } from "lucide-react";
import type { Selection, Task } from "./selection";

export function SelectButton({ selection, disabled }: { selection: Selection; disabled: boolean }) {
  return (
    <button
      className="tool select-plans"
      aria-label="Select"
      disabled={disabled}
      aria-pressed={selection.active}
      aria-description="⌘ or Ctrl-click to toggle. Shift-click for a range."
      data-hint="Select"
      onClick={selection.active ? selection.cancel : selection.begin}
    >
      <SquareDashedMousePointer size={16} />
    </button>
  );
}

export const verbs = {
  move: "Move to day",
  shift: "Shift time",
  duplicate: "Duplicate",
  remove: "Remove",
  edit: "Edit activities",
};

export const taskIcons = {
  move: CalendarArrowRight,
  shift: Clock3,
  duplicate: Copy,
  remove: Trash2,
  edit: Pencil,
};

export function SelectionBar({
  selection,
  order,
  disabled,
}: {
  selection: Selection;
  order?: SelectedId[];
  disabled: boolean;
}) {
  if (!selection.active) return null;
  const count = selection.ids.length;
  function action(task: Task) {
    const Icon = taskIcons[task];
    return (
      <button
        className="activity-link"
        aria-label={verbs[task]}
        data-hint={verbs[task]}
        disabled={disabled || !count}
        onClick={() => selection.open(task)}
      >
        <Icon size={16} />
        <span>{verbs[task]}</span>
      </button>
    );
  }
  return (
    <div className="selection-bar" role="group" aria-label="Selection actions">
      <strong role="status">{count} selected</strong>
      {order && (
        <button className="activity-link" disabled={!order.length} onClick={() => selection.selectAll(order)}>
          Select all shown
        </button>
      )}
      <button className="activity-link" disabled={!count} onClick={() => selection.selectAll([])}>
        Clear
      </button>
      {order ? (
        action("edit")
      ) : (
        <>
          {action("move")}
          {action("shift")}
          {action("duplicate")}
          {action("remove")}
        </>
      )}
      <button className="activity-link" onClick={selection.cancel}>
        Cancel
      </button>
    </div>
  );
}
