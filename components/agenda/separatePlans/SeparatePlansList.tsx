"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { periodLabel, planNames, SeparatePlansMark } from "./SeparatePlansParts";
import { SeparatePlansSwitch } from "./SeparatePlansSwitch";
import type { SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";

export function SeparatePlansList({
  agenda,
  span,
  children,
}: {
  agenda: AgendaState;
  span: SeparatePlansSpan;
  children: ReactNode;
}) {
  const { dragProps, onEditSeparatePlans, onMenu, overview, pick, readOnly, shownPath } = agenda;
  const { separatePlans, start } = span;
  const names = overview ? "Everyone" : planNames(agenda, shownPath(separatePlans));
  return (
    <div
      className="ag-separate-plans-list"
      data-ag-entry={separatePlans.id}
      data-minute={start}
      onContextMenu={(event) => onMenu(event, { kind: "separatePlans", id: separatePlans.id })}
      {...(span.offset ? {} : dragProps(separatePlans))}
    >
      <div className="ag-separate-plans-edge" data-hint={overview ? "Separate plans" : names}>
        <SeparatePlansMark agenda={agenda} span={span} initialsThatFit={4} />
      </div>
      <div className="ag-separate-plans-rows">
        <div className="ag-separate-plans-header">
          {overview ? <span>Separate plans</span> : <SeparatePlansSwitch agenda={agenda} span={span} />}
          {!readOnly && onEditSeparatePlans && (
            <button
              type="button"
              className="tool"
              aria-label={`Separate plans for ${names} · ${periodLabel(agenda, span)}`}
              data-hint="Edit separate plans"
              {...pick(separatePlans.id)}
              onClick={() => onEditSeparatePlans(separatePlans.id)}
            >
              <Pencil size={16} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
