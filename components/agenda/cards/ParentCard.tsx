"use client";

import type { DragEvent, MouseEvent } from "react";
import { type LucideIcon, Sparkles } from "lucide-react";
import { type IdeaItem, rangeLabel } from "@/lib/model";
import { itemIcon } from "../../ui/marks/itemIcons";
import { iconLabel } from "../../ui/items";
import { CardMarks, visitBookingLabel } from "./AgendaCard";
import { CardTitle } from "./CardTitle";
import { visitInitials } from "./Initials";
import { ParentHeader } from "./ParentHeader";
import { PossibleStops } from "../days/PossibleStops";
import { ResizeHandle } from "./ResizeHandle";
import { VisitCard } from "./VisitCard";
import {
  dayOfSpan,
  duringResize,
  type Positioned,
  type RegionLayout,
  type ParentSpan,
} from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { usePeek } from "./usePeek";

function ParentName({ title, icon: Icon, hint }: { title: string; icon: LucideIcon; hint: string }) {
  return (
    <span className="ag-event-name ag-activity-title">
      <Icon size={14} aria-hidden="true" data-hint={hint} />
      <span>{title}</span>
    </span>
  );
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
  const {
    allowDrop,
    canEdit,
    canMove,
    canResize,
    dragProps,
    drop,
    dropTarget,
    held,
    lifted,
    hourHeight,
    items,
    list,
    onEdit,
    onMenu,
    openRegion,
    placement,
    preview,
    setOpenRegion,
    showAdd,
    timeAtDrag,
    trigger,
    pick,
  } = agenda;
  const { item } = span;
  const { start, end } = duringResize(span, preview);
  const day = dayOfSpan(span);
  const { title } = item;
  const suggestions = items.filter(
    (plan): plan is IdeaItem => plan.kind === "idea" && plan.parentId === item.id,
  );
  const expanded = openRegion === item.id;
  const showSuggestions = suggestions.length > 0 || showAdd || canMove;
  const summaryId = `ag-region-${item.id}`;
  const icon = itemIcon(item.category, item.subcategory);
  const hint = iconLabel(item.category, item.subcategory);
  const booking = visitBookingLabel(item);
  const label = [title, "Parent activity", rangeLabel(start, end), booking, item.conflict && "Time conflict"]
    .filter(Boolean)
    .join(", ");
  const dropInRegion = (event: DragEvent) => {
    const column = event.currentTarget.closest("[data-ag-day]");
    const minute = column ? timeAtDrag(event, column) : start;
    return { day, minute, parentId: item.id };
  };
  const press = (event: MouseEvent) => {
    pick(item.id).onClickCapture?.(event as MouseEvent<HTMLElement>);
    if (!event.isDefaultPrevented()) onEdit?.(item.id);
  };
  const style = placement({ ...span, start, end }, agenda.dayStart, layout.height, 4, 0);
  const childStarts = layout.visits
    .filter((visit) => !dropTarget || visit.item.id !== dropTarget.sourceId)
    .map((visit) => visit.start);
  if (dropTarget?.parentId === item.id && dropTarget.minute !== undefined)
    childStarts.push(dropTarget.minute);
  const space = ((Math.min(...childStarts) - start) / 60) * hourHeight;
  const peek = usePeek({ expanded, dragging: !!dropTarget, space });
  const content = (
    <>
      <CardMarks
        booking={booking}
        mismatch={!!item.mismatchedBookings[0]?.ticketTime}
        conflict={item.conflict}
        initials={visitInitials(agenda, item)}
      />
      <ParentName title={title} icon={icon} hint={hint} />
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
      <CardTitle agenda={agenda} item={item} label={label}>
        {content}
      </CardTitle>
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
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- The button with its name does the same.
    <article
      data-ag-entry={item.id}
      data-minute={start}
      className={`ag-region${expanded ? " ag-expanded" : ""}${dropTarget?.parentId === item.id ? " ag-over" : ""}`}
      data-held={held === item.id}
      data-lifted={lifted === item.id}
      data-opens={canEdit && !list}
      style={list ? undefined : style}
      onClick={canEdit && !list ? (event) => event.target === event.currentTarget && press(event) : undefined}
      {...(list ? dragProps(item) : peek.card)}
      onContextMenu={(event) => onMenu(event, { kind: "item", id: item.id })}
      onDragOver={(event) => allowDrop(event, dropInRegion(event))}
      onDrop={(event) => drop(event, dropInRegion(event))}
    >
      {list ? (
        header
      ) : (
        <ParentHeader
          title={title}
          icon={icon}
          iconLabel={hint}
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
      {expanded && <PossibleStops agenda={agenda} item={item} id={summaryId} suggestions={suggestions} />}
    </article>
  );
}
