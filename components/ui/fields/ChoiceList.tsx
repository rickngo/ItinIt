"use client";

import type { ReactNode } from "react";
import { Circle, CircleCheck } from "lucide-react";

export function ChoiceList<Id extends string>({
  label,
  rows,
  chosen,
  disabled,
  choose,
  open,
}: {
  label: string;
  rows: {
    id: Id;
    name: string;
    note?: ReactNode;
    end?: ReactNode;
  }[];
  chosen?: Id;
  disabled: boolean;
  choose: (id?: Id) => void;
  open: (id: Id) => void;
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
            <button type="button" className="detail-item" onClick={() => open(id)}>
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
