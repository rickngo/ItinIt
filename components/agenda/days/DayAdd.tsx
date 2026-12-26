"use client";

import { Plus } from "lucide-react";
import { AddWindow } from "../../adding/AddWindow";
import { useAnchoredWindow } from "../../ui/hooks/useAnchoredWindow";
import type { AgendaState } from "../useAgenda";

export function DayAdd({ agenda, day }: { agenda: AgendaState; day: string }) {
  const { anchor, button, close, open, style } = useAnchoredWindow("--day");
  return (
    <>
      <button
        type="button"
        className="ag-add"
        style={style}
        disabled={!agenda.canAdd}
        aria-label={`Add an activity on ${day}`}
        data-hint="Add activity"
        {...button}
      >
        <Plus size={16} />
      </button>
      {open && <AddWindow day={day} anchor={anchor} onClose={close} />}
    </>
  );
}
