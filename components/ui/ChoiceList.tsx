"use client";

import type { ReactNode } from "react";
import { Circle, CircleCheck } from "lucide-react";

/** Alternatives in a side panel: the circle chooses one, and the name opens it. */
export function ChoiceList({
  label,
  rows,
  chosen,
  disabled,
  choose,
  open,
}: {
  label: string;
  rows: {
    id: string;
    name: string;
    /** On the right in the row, such as a price. */
    note?: ReactNode;
    /** Beside the row. */
    end?: ReactNode;
  }[];
  /** Missing while nothing is chosen. */
  chosen?: string;
  disabled: boolean;
  /** Without one, the choice is open again. */
  choose: (id?: string) => void;
  open: (id: string) => void;
}) {
  return (
    <ul className="detail-list choice-list" aria-label={label}>
      {rows.map(({ id, name, note, end }) => {
        const current = id === chosen;
        const Icon = current ? CircleCheck : Circle;
        return (
          <li key={id}>
            <button
              type="button"
              className="choice"
              aria-label={"Choose " + name}
              aria-pressed={current}
              data-hint={current ? "Chosen" : "Choose"}
              disabled={disabled}
              onClick={() => choose(current ? undefined : id)}
            >
              <Icon size={18} aria-hidden="true" />
            </button>
            <button type="button" className="detail-entry" onClick={() => open(id)}>
              <strong>{name}</strong>
              {note && <span>{note}</span>}
            </button>
            {end}
          </li>
        );
      })}
    </ul>
  );
}
