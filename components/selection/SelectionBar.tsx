"use client";

import type { ReactNode } from "react";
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

export function SelectionBar({
  selection,
  order,
  disabled,
}: {
  selection: Selection;
  order?: string[];
  disabled: boolean;
}) {
  if (!selection.active) return null;
  const count = selection.ids.length;
  function action(task: Task, icon: ReactNode) {
    return (
      <button
        className="activity-link"
        aria-label={verbs[task]}
        data-hint={verbs[task]}
        disabled={disabled || !count}
        onClick={() => selection.open(task)}
      >
        {icon}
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
        action("edit", <Pencil size={16} />)
      ) : (
        <>
          {action("move", <CalendarArrowRight size={16} />)}
          {action("shift", <Clock3 size={16} />)}
          {action("duplicate", <Copy size={16} />)}
          {action("remove", <Trash2 size={16} />)}
        </>
      )}
      <button className="activity-link" onClick={selection.cancel}>
        Cancel
      </button>
    </div>
  );
}
