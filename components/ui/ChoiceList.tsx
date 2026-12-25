"use client";

import type { ReactNode } from "react";
import { Circle, CircleCheck } from "lucide-react";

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
    note?: ReactNode;
    end?: ReactNode;
  }[];
  chosen?: string;
  disabled: boolean;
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
