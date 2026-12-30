"use client";

import { X } from "lucide-react";
import {
  clockFields,
  formatDate,
  formatTime,
  localEndpoint,
  type Path,
  travelerNames,
  rangeLabel,
} from "@/lib/model";
import { Avatar } from "../../ui/marks/Avatar";
import { SeparatePlansIcon } from "../../ui/marks/toolIcons";
import type { SeparatePlansSpan } from "../agendaLayout";
import { PeopleMarks } from "../../travelers/PeopleMarks";
import type { AgendaState } from "../useAgenda";

export function planNames({ labels, selfId, trip }: AgendaState, path: Path) {
  return travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
}

export function shownHours(
  { preview }: AgendaState,
  { separatePlans, start, end, last, offset }: SeparatePlansSpan,
) {
  if (preview?.id !== separatePlans.id) return { start, end };
  return { start: offset ? start : (preview.start ?? start), end: last ? preview.end : end };
}

export function periodLabel(agenda: AgendaState, span: SeparatePlansSpan) {
  const { separatePlans, last } = span;
  const { start, end } = shownHours(agenda, span);
  if (last) return rangeLabel(start, end);
  return `until ${formatDate(localEndpoint(separatePlans.time.end).date)} · ${formatTime(clockFields(separatePlans.time).endTime)}`;
}

export function SeparatePlansPeople({
  agenda,
  path,
  initialsThatFit,
}: {
  agenda: AgendaState;
  path: Path;
  initialsThatFit: number;
}) {
  if (!path.travelerIds.length) return <Avatar small name={path.name.split(" ").at(-1)} />;
  return <PeopleMarks trip={agenda.trip} ids={path.travelerIds} fit={initialsThatFit} />;
}

export function SeparatePlansMark({
  agenda,
  span,
  initialsThatFit,
}: {
  agenda: AgendaState;
  span: SeparatePlansSpan;
  initialsThatFit: number;
}) {
  return (
    <span className="ag-separate-plans-mark">
      <SeparatePlansIcon size={14} aria-hidden="true" />
      {!agenda.overview && (
        <SeparatePlansPeople
          agenda={agenda}
          path={agenda.shownPath(span.separatePlans)}
          initialsThatFit={initialsThatFit}
        />
      )}
    </span>
  );
}

export function CloseSeparatePlans({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="tool"
      aria-label="Close separate plans"
      data-hint="Close"
      onClick={onClose}
    >
      <X size={16} />
    </button>
  );
}
