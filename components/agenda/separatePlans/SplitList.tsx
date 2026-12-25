"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { periodLabel, planNames, SplitMark } from "./SplitParts";
import { SplitSwitch } from "./SplitSwitch";
import type { SplitSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";

export function SplitList({
  agenda,
  span,
  children,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  children: ReactNode;
}) {
  const { dragProps, onEditSplit, overview, pick, readOnly, shownPath } = agenda;
  const { split, start } = span;
  const names = overview ? "Everyone" : planNames(agenda, shownPath(split));
  return (
    <div
      className="ag-split-list"
      data-ag-entry={split.id}
      data-minute={start}
      {...(span.offset ? {} : dragProps(split))}
    >
      <div className="ag-split-edge" data-hint={overview ? "Separate plans" : names}>
        <SplitMark agenda={agenda} span={span} initialsThatFit={4} />
      </div>
      <div className="ag-split-rows">
        <div className="ag-split-header">
          {overview ? <span>Separate plans</span> : <SplitSwitch agenda={agenda} span={span} />}
          {!readOnly && onEditSplit && (
            <button
              type="button"
              className="tool"
              aria-label={`Separate plans for ${names} · ${periodLabel(agenda, span)}`}
              data-hint="Edit separate plans"
              {...pick(split.id)}
              onClick={() => onEditSplit(split.id)}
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
