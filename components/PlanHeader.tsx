"use client";

import { ChevronDown } from "lucide-react";
import { clockFields, formatDate, formatTime, localEndpoint, pathFor, travelerNames } from "@/lib/model";
import { clockLabel, rangeLabel } from "./agendaLayout";
import type { SplitSpan } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** Names whose plan is showing while the group is split up. */
export function PlanHeader({
  agenda,
  span,
  pinned = false,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  pinned?: boolean;
}) {
  const {
    from,
    hourHeight,
    labels,
    list,
    onEditSplit,
    onPublicGroup,
    overview,
    preview,
    publicGroups,
    readOnly,
    selfId,
    travelerId,
    trip,
    pick,
  } = agenda;
  const { split, start, end, header } = span;
  const path = pathFor(split, travelerId ?? "") ?? split.paths[0];
  const names = overview
    ? "Separate plans"
    : travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
  const finish = preview?.id === split.id && span.last ? preview.end : end;
  const clock = clockFields(split.time);
  const duration = span.last
    ? rangeLabel(start, finish)
    : "until " + formatDate(localEndpoint(split.time.end).date) + " · " + formatTime(clock.endTime);
  const label = names + " · " + duration;
  const short = span.last
    ? "until " + clockLabel(finish).replace(":00", "")
    : "until " + formatDate(localEndpoint(split.time.end).date);
  const compact =
    !overview && path.travelerIds.length > 2
      ? travelerNames(trip, path.travelerIds.slice(0, 1), selfId, labels) +
        " +" +
        (path.travelerIds.length - 1)
      : names;
  const content = (
    <>
      <span>{list ? names : compact}</span>
      <span>{list ? duration : short}</span>
    </>
  );
  return (
    <div
      className="ag-plan-header"
      data-ag-entry={split.id}
      data-minute={start}
      style={list || pinned ? undefined : { top: (header! / 60 - from) * hourHeight }}
    >
      {onPublicGroup ? (
        <>
          <select
            aria-label={"View plan on " + span.day}
            value={publicGroups?.[split.id] ?? 0}
            onChange={(e) => onPublicGroup(split.id, Number(e.target.value))}
          >
            {split.paths.map((p, i) => (
              <option key={i} value={i}>
                {p.name}
              </option>
            ))}
          </select>
          <span>{list ? duration : short}</span>
        </>
      ) : !readOnly && onEditSplit ? (
        <button
          type="button"
          aria-label={"Separate plans for " + label}
          {...pick(split.id)}
          onClick={() => onEditSplit(split.id)}
        >
          {content}
          <ChevronDown size={14} />
        </button>
      ) : (
        <div>{content}</div>
      )}
    </div>
  );
}
