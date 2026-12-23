"use client";

import type { DragEvent } from "react";
import { Backpack, Sparkles, TriangleAlert } from "lucide-react";
import type { IdeaItem, OutingItem } from "@/lib/model";
import { OutingHeader } from "./OutingHeader";
import { PossibleStops } from "./PossibleStops";
import { ResizeHandle } from "./ResizeHandle";
import { VisitCard } from "./VisitCard";
import { minuteTime, type Positioned, rangeLabel, type RegionLayout, type Span } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** An outing with the visits inside it. */
export function RegionCard({
  agenda,
  span,
  layout,
}: {
  agenda: AgendaState;
  span: Positioned<Span<OutingItem>>;
  layout: RegionLayout;
}) {
  const {
    allowDrop,
    canEdit,
    canMove,
    canResize,
    dragProps,
    drop,
    dropTarget,
    from,
    hourHeight,
    items,
    list,
    onEdit,
    onMove,
    openRegion,
    placement,
    preview,
    setDropTarget,
    setOpenRegion,
    showAdd,
    timeAtDrag,
    timeAtY,
    trigger,
    trip,
    pick,
  } = agenda;
  const { item, start } = span;
  const end = preview?.id === item.id ? preview.end : span.end;
  const day = item.date;
  const { title } = item;
  const suggestions = items.filter(
    (entry): entry is IdeaItem => entry.kind === "idea" && entry.blockId === item.id,
  );
  const expanded = openRegion === item.id;
  const showSuggestions = suggestions.length > 0 || showAdd || canMove;
  const summaryId = `ag-region-${item.id}`;
  const label = [title, "Region", rangeLabel(start, end), item.conflict && "Time conflict"]
    .filter(Boolean)
    .join(", ");
  const dropInRegion = (event: DragEvent) => {
    const column = event.currentTarget.closest("[data-ag-day]");
    const minute = column ? timeAtDrag(event, column) : start;
    return { day, minute, blockId: item.id };
  };
  const style = placement({ ...span, end }, from * 60, layout.height, 4, 0);
  const childStarts = layout.visits
    .filter((visit) => !dropTarget || visit.item.id !== dropTarget.sourceId)
    .map((visit) => visit.start);
  if (dropTarget?.blockId === item.id && dropTarget.minute !== undefined) childStarts.push(dropTarget.minute);
  const content = (
    <>
      {item.conflict && (
        <span className="ag-event-meta">
          <TriangleAlert size={14} className="ag-conflict" aria-hidden="true" data-hint="Time conflict" />
        </span>
      )}
      <span className="ag-event-name ag-activity-title">
        <Backpack size={14} aria-hidden="true" data-hint="Outing" />
        <span>{title}</span>
      </span>
      <span className="ag-event-time">{rangeLabel(start, end)}</span>
    </>
  );
  const visits = layout.visits.map((visit) => (
    <VisitCard
      key={visit.item.id + (visit.legSegment ?? "")}
      agenda={agenda}
      span={visit}
      baseline={start}
      container="region"
    />
  ));
  const header = (
    <div className="ag-region-header" {...(!list ? dragProps(item) : {})}>
      {canEdit ? (
        <button
          type="button"
          className="ag-event-title"
          aria-label={label}
          {...pick(item.id)}
          onClick={() => onEdit?.(item.id)}
        >
          {content}
        </button>
      ) : (
        <div className="ag-event-title">
          {content}
          {item.conflict && <span className="ag-sr">Time conflict</span>}
        </div>
      )}
      <div className="ag-region-controls">
        {showSuggestions && (
          <button
            type="button"
            className="ag-suggestions-toggle"
            ref={expanded ? trigger : undefined}
            aria-controls={summaryId}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Hide" : "Show"} suggestions for ${title}`}
            data-hint="Possible stops"
            onClick={() => setOpenRegion(expanded ? null : item.id)}
          >
            <Sparkles size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
  return (
    <article
      data-ag-entry={item.id}
      data-minute={start}
      className={`ag-region${expanded ? " ag-expanded" : ""}${dropTarget?.blockId === item.id ? " ag-over" : ""}`}
      style={list ? undefined : style}
      {...(list ? dragProps(item) : {})}
      onDragOver={(event) => allowDrop(event, dropInRegion(event))}
      onDrop={(event) => drop(event, dropInRegion(event))}
    >
      {list ? (
        header
      ) : (
        <OutingHeader
          title={title}
          expanded={expanded}
          dragging={!!dropTarget}
          space={((Math.min(...childStarts) - start) / 60) * hourHeight}
          height={Number(style.height)}
          canMove={canMove}
          drag={dragProps(item)}
          onTouchMove={(x, y, offset, commit) => {
            const column = document.elementFromPoint(x, y)?.closest<HTMLElement>(".ag-column");
            const day = column?.dataset.agDay;
            if (!column || !day || day < trip.startDate || day > trip.endDate) {
              setDropTarget(null);
              return;
            }
            const minute = timeAtY(column, y - offset);
            setDropTarget(commit ? null : { day, minute, sourceId: item.id });
            if (commit) onMove?.(item.id, day, minuteTime(minute));
          }}
          onCancelDrag={() => setDropTarget(null)}
        >
          {header}
        </OutingHeader>
      )}
      {list ? visits : <div className="ag-outing-visits">{visits}</div>}
      {canResize && <ResizeHandle agenda={agenda} span={span} />}
      {expanded && <PossibleStops agenda={agenda} item={item} id={summaryId} suggestions={suggestions} />}
    </article>
  );
}
