"use client";

import { type CSSProperties, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { ActivityChoices } from "./ActivityChoices";
import type { AgendaState } from "../useAgenda";
import { useAnchor } from "../../ui/hooks/useAnchor";

export function DayAdd({ agenda, day }: { agenda: AgendaState; day: string }) {
  const anchor = useAnchor("--day");
  const [open, setOpen] = useState(false);
  // A press outside the window closes it, so a press on the plus must not open it again.
  const closing = useRef(false);
  return (
    <>
      <button
        type="button"
        className="ag-add view-menu-button"
        style={{ "--menu-anchor": anchor } as CSSProperties}
        disabled={!agenda.canAdd}
        aria-label={`Add an activity on ${day}`}
        aria-haspopup="true"
        aria-expanded={open}
        data-hint="Add activity"
        onPointerDown={() => (closing.current = open)}
        onClick={() => {
          setOpen(!closing.current);
          closing.current = false;
        }}
      >
        <Plus size={16} />
      </button>
      {open && <ActivityChoices agenda={agenda} day={day} anchor={anchor} onClose={() => setOpen(false)} />}
    </>
  );
}
