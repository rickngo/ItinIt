"use client";

import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { clockFields, formatDate, formatTime, localEndpoint, type Path, travelerNames } from "@/lib/model";
import { Avatar, useTravelerPhotos } from "../ui/Avatar";
import { SplitDown } from "../ui/toolIcons";
import { rangeLabel, type SplitSpan } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** Who follows a plan. A view link has groups instead of names. */
export function planNames({ labels, selfId, trip }: AgendaState, path: Path) {
  return travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
}

/** When the plans are separate, also while the end is being dragged. */
export function periodLabel({ preview }: AgendaState, { split, start, end, last }: SplitSpan) {
  if (last) return rangeLabel(start, preview?.id === split.id ? preview.end : end);
  return `until ${formatDate(localEndpoint(split.time.end).date)} · ${formatTime(clockFields(split.time).endTime)}`;
}

/** The initials of everyone in a plan, as many as fit. */
export function SplitPeople({ agenda, path, room }: { agenda: AgendaState; path: Path; room: number }) {
  const { labels, trip } = agenda;
  const photos = useTravelerPhotos();
  const people = path.travelerIds.length
    ? path.travelerIds.map((id) => ({
        id,
        name: labels.get(id) ?? trip.travelers.find((t) => t.id === id)?.name ?? "",
      }))
    : [{ id: path.id, name: path.name.split(" ").at(-1) ?? "" }];
  const shown = people.length > room ? Math.max(0, room - 1) : people.length;
  return (
    <>
      {people.slice(0, shown).map((p) => (
        <Avatar key={p.id} small name={p.name} photo={photos.get(p.id)} />
      ))}
      {room > 0 && shown < people.length && (
        <span className="ag-split-more" aria-hidden="true">
          +{people.length - shown}
        </span>
      )}
    </>
  );
}

/** The split icon with the initials of everyone in the plan on screen. */
export function SplitMark({ agenda, span, room }: { agenda: AgendaState; span: SplitSpan; room: number }) {
  return (
    <>
      <SplitDown size={14} aria-hidden="true" />
      {!agenda.overview && <SplitPeople agenda={agenda} path={agenda.shownPath(span.split)} room={room} />}
    </>
  );
}

/** Chooses which of the plans to look at. */
export function SplitSwitch({ agenda, span }: { agenda: AgendaState; span: SplitSpan }) {
  const { shownPath, showPath } = agenda;
  const { split, day } = span;
  const current = shownPath(split);
  const toggle = useRef<HTMLDivElement>(null);
  // With more names than fit, the chosen one is always in sight, with a part of the next to click.
  useLayoutEffect(() => {
    const row = toggle.current!;
    const view = row.getBoundingClientRect();
    const chosen = row.querySelector('[aria-pressed="true"]')!.getBoundingClientRect();
    const before = view.left + 28 - chosen.left;
    const after = chosen.right + 28 - view.right;
    if (before > 0) row.scrollLeft -= before;
    else if (after > 0) row.scrollLeft += after;
  }, [current]);
  return (
    <div ref={toggle} className="toggle" role="group" aria-label={"View plan on " + day}>
      {split.paths.map((path) => {
        const names = planNames(agenda, path);
        const others = path.travelerIds.length - 1;
        const first = others > 0 && planNames(agenda, { ...path, travelerIds: path.travelerIds.slice(0, 1) });
        return (
          <button
            key={path.id}
            type="button"
            aria-pressed={path === current}
            aria-label={names}
            data-hint={names}
            onClick={() => showPath(split, path)}
          >
            <span>{names}</span>
            <span>{first ? `${first} +${others}` : names}</span>
          </button>
        );
      })}
    </div>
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
