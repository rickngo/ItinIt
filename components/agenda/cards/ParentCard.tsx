"use client";

import type { DragEvent, MouseEvent } from "react";
import type { VisitItem } from "@/lib/model";
import {
  dayOfSpan,
  duringResize,
  type ParentSpan,
  type Positioned,
  type RegionLayout,
} from "../agendaLayout";
import { PossibleStops } from "../days/PossibleStops";
import type { AgendaState } from "../useAgenda";
import { ParentHeader } from "./ParentHeader";
import { parentLabel, ParentTitle, stopsFor } from "./ParentTitle";
import { ResizeHandle } from "./ResizeHandle";
import { usePeek } from "./usePeek";
import { VisitCard } from "./VisitCard";

function pressParent({ onEdit, onPick }: AgendaState, { id }: VisitItem) {
  return (event: MouseEvent) => {
    onPick(id).onClickCapture?.(event as MouseEvent<HTMLElement>);
    if (!event.isDefaultPrevented()) onEdit?.(id);
  };
}

function dropInParent(
  { allowDrop, drop, timeAtDrag }: AgendaState,
  { id: parentId }: VisitItem,
  day: string,
  start: number,
) {
  const at = (event: DragEvent) => {
    const column = event.currentTarget.closest("[data-ag-day]");
    return { day, minute: column ? timeAtDrag(event, column) : start, parentId };
  };
  return {
    onDragOver: (event: DragEvent<HTMLElement>) => allowDrop(event, at(event)),
    onDrop: (event: DragEvent<HTMLElement>) => drop(event, at(event)),
  };
}

function spaceAbove(
  { dropTarget, hourHeight }: AgendaState,
  { visits }: RegionLayout,
  parentId: string,
  start: number,
) {
  const starts = visits
    .filter((visit) => !dropTarget || visit.item.id !== dropTarget.sourceId)
    .map((visit) => visit.start);
  if (dropTarget?.parentId === parentId && dropTarget.minute !== undefined) starts.push(dropTarget.minute);
  return ((Math.min(...starts) - start) / 60) * hourHeight;
}

export function ParentCard({
  agenda,
  span,
  layout,
}: {
  agenda: AgendaState;
  span: Positioned<ParentSpan>;
  layout: RegionLayout;
}) {
  const { canEdit, canResize, dayStart, dragProps, dropTarget, held, lifted, list, onMenu } = agenda;
  const { openRegion, placement, preview } = agenda;
  const { item } = span;
  const { start, end } = duringResize(span, preview);
  const expanded = openRegion === item.id;
  const stopsId = `ag-region-${item.id}`;
  const press = pressParent(agenda, item);
  const style = placement({ ...span, start, end }, dayStart, layout.height, 4, 0);
  const space = spaceAbove(agenda, layout, item.id, start);
  const peek = usePeek({ expanded, dragging: !!dropTarget, space });
  const visits = layout.visits.map((visit) => (
    <VisitCard
      key={visit.item.id + (visit.legSegment ?? "")}
      agenda={agenda}
      span={visit}
      baseline={start}
      container="region"
    />
  ));
  const header = <ParentTitle agenda={agenda} item={item} hours={{ start, end }} stopsId={stopsId} />;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- The button with its name does the same.
    <article
      data-ag-item={item.id}
      data-minute={start}
      className={`ag-region${expanded ? " ag-expanded" : ""}${dropTarget?.parentId === item.id ? " ag-over" : ""}`}
      data-held={held === item.id}
      data-lifted={lifted === item.id}
      data-opens={canEdit && !list}
      style={list ? undefined : style}
      onClick={canEdit && !list ? (event) => event.target === event.currentTarget && press(event) : undefined}
      {...(list ? dragProps(item) : peek.card)}
      onContextMenu={(event) => onMenu(event, { kind: "item", id: item.id })}
      {...dropInParent(agenda, item, dayOfSpan(span), start)}
    >
      {list ? (
        header
      ) : (
        <ParentHeader
          label={parentLabel(item)}
          peek={peek}
          space={space}
          height={Number(style.height)}
          drag={dragProps(item)}
          press={canEdit ? press : undefined}
        >
          {header}
        </ParentHeader>
      )}
      {list ? visits : <div className="ag-parent-visits">{visits}</div>}
      {canResize && held === item.id && <ResizeHandle agenda={agenda} span={span} edge="start" />}
      {canResize && <ResizeHandle agenda={agenda} span={span} />}
      {expanded && (
        <PossibleStops agenda={agenda} item={item} id={stopsId} suggestions={stopsFor(agenda, item.id)} />
      )}
    </article>
  );
}
