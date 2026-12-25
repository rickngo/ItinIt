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
import { SplitDown } from "../../ui/marks/toolIcons";
import type { SplitSpan } from "../agendaLayout";
import { Initials } from "../cards/Initials";
import type { AgendaState } from "../useAgenda";

export function planNames({ labels, selfId, trip }: AgendaState, path: Path) {
  return travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
}

export function shownHours({ preview }: AgendaState, { split, start, end, last, offset }: SplitSpan) {
  if (preview?.id !== split.id) return { start, end };
  return { start: offset ? start : (preview.start ?? start), end: last ? preview.end : end };
}

export function periodLabel(agenda: AgendaState, span: SplitSpan) {
  const { split, last } = span;
  const { start, end } = shownHours(agenda, span);
  if (last) return rangeLabel(start, end);
  return `until ${formatDate(localEndpoint(split.time.end).date)} · ${formatTime(clockFields(split.time).endTime)}`;
}

export function SplitPeople({
  agenda,
  path,
  initialsThatFit,
}: {
  agenda: AgendaState;
  path: Path;
  initialsThatFit: number;
}) {
  if (!path.travelerIds.length) return <Avatar small name={path.name.split(" ").at(-1)} />;
  return <Initials agenda={agenda} ids={path.travelerIds} fit={initialsThatFit} />;
}

export function SplitMark({
  agenda,
  span,
  initialsThatFit,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  initialsThatFit: number;
}) {
  return (
    <>
      <SplitDown size={14} aria-hidden="true" />
      {!agenda.overview && (
        <SplitPeople agenda={agenda} path={agenda.shownPath(span.split)} initialsThatFit={initialsThatFit} />
      )}
    </>
  );
}

export function CloseSplit({ onClose }: { onClose: () => void }) {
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
