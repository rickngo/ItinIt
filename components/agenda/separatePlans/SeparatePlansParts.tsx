"use client";

import { X } from "lucide-react";
import { formatDate, formatTime, type Path, travelerNames, rangeLabel } from "@/lib/model";
import { Avatar } from "../../ui/marks/Avatar";
import { SeparatePlansIcon } from "../../ui/marks/toolIcons";
import type { SeparatePlansSpan } from "../agendaLayout";
import { PeopleMarks } from "../../travelers/PeopleMarks";
import type { AgendaState } from "../useAgenda";
import { sure } from "@/lib/sure";

export function planNames({ labels, selfId, trip }: AgendaState, path: Path) {
  return travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
}

export function shownHours(
  { preview }: AgendaState,
  { separatePlans, start, end, first, last }: SeparatePlansSpan,
) {
  if (preview?.id !== separatePlans.id) return { start, end };
  return { start: first ? (preview.start ?? start) : start, end: last ? preview.end : end };
}

export function periodLabel(agenda: AgendaState, span: SeparatePlansSpan) {
  const { ends, last } = span;
  const { start, end } = shownHours(agenda, span);
  if (last) return rangeLabel(start, end);
  const [date, time] = ends.split("T");
  return `until ${formatDate(sure(date))} · ${formatTime(sure(time))}`;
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
