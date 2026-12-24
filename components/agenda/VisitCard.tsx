"use client";

import type { LucideIcon } from "lucide-react";
import { areaLabel, formatTime, localEndpoint, type VisitItem } from "@/lib/model";
import { itemIcon } from "../ui/itemIcons";
import { categoryNames, iconLabel } from "../ui/items";
import { CardContent, CardMarks, durationLabel } from "./AgendaCard";
import { ResizeHandle } from "./ResizeHandle";
import type { Positioned, Span } from "./agendaLayout";
import { itemColor } from "./itemColor";
import type { AgendaState } from "./useAgenda";
import { visitDetails, type VisitDetails } from "./visitDetails";

/** A flight, train or other leg: both clocks, and where it leaves and lands. */
function LegContent({
  list,
  span,
  end,
  details,
  icon: Icon,
}: {
  list: boolean;
  span: Positioned<Span<VisitItem>>;
  end: number;
  details: VisitDetails;
  icon: LucideIcon;
}) {
  const { item, start } = span;
  const { bookingLabel, landing, leg, mismatch } = details;
  if (!leg) return null;
  return (
    <>
      <CardMarks
        booking={bookingLabel}
        mismatch={mismatch}
        conflict={item.conflict}
        attending={item.unusualAttendance ? item.attendeeIds.length : undefined}
      />
      {(span.endpoint || span.legSegment === "middle") && (
        <span className="ag-event-meta">
          {span.endpoint === "departure"
            ? "Departs " + item.route?.from
            : landing
              ? (item.landing ? "Lands at " : "Arrives at ") + item.route?.to
              : "In transit"}
        </span>
      )}
      <span className="ag-event-name ag-activity-title">
        <Icon size={14} aria-hidden="true" data-hint={iconLabel(item.category, item.subcategory)} />
        <span data-name>{leg.route}</span>
      </span>
      <span className="ag-leg-times">
        <span className="ag-event-time">{leg.clocks}</span>
        <span className="ag-leg-duration">{leg.duration}</span>
      </span>
      {leg.differentClocks && (list || end - start >= 80) && (
        <span className="ag-leg-endpoints">
          Departs · {leg.departure}
          <br />
          Arrives · {leg.arrival}
        </span>
      )}
      {!list && landing && span.legSegment === "last" && (
        <span className="ag-landing-time" aria-hidden="true">
          {item.route?.to} · {formatTime(localEndpoint(item.arrival!).time)}
        </span>
      )}
    </>
  );
}

/** One visit or journey leg on the calendar, on its own or inside an outing. */
export function VisitCard({
  agenda,
  span,
  baseline,
  container,
}: {
  agenda: AgendaState;
  span: Positioned<Span<VisitItem>>;
  baseline: number;
  container?: "region";
}) {
  const {
    canEdit,
    canResize,
    cardMinimum,
    cards,
    dragProps,
    dropTarget,
    held,
    lifted,
    list,
    onEdit,
    placement,
    preview,
    pick,
  } = agenda;
  const { item } = span;
  const resizing = preview?.id === item.id ? preview : undefined;
  const start = resizing?.start ?? span.start;
  const end = resizing?.end ?? span.end;
  const shown = { ...span, start, end };
  const details = visitDetails(agenda, shown);
  const { title, time, location, decision, bookingLabel, mismatch, people, participants, leg, label } =
    details;
  const cardStyle = container
    ? placement(shown, baseline, 0, 2, 0)
    : placement(shown, baseline, cardMinimum(span));
  const icon = itemIcon(item.category, item.subcategory);
  const content = leg ? (
    <LegContent list={list} span={span} end={end} details={details} icon={icon} />
  ) : (
    <CardContent
      settings={cards}
      icon={icon}
      iconLabel={iconLabel(item.category, item.subcategory)}
      title={title}
      time={time}
      participants={participants}
      category={categoryNames[item.category]}
      duration={durationLabel(end - start)}
      location={item.category === "transport" ? location : areaLabel(item.region, item.subRegion)}
      attending={item.unusualAttendance ? item.attendeeIds.length : undefined}
      conflict={item.conflict || item.crossing}
      decision={decision}
      booking={bookingLabel}
      mismatch={mismatch}
      people={people}
    />
  );
  return (
    <article
      data-ag-entry={item.id}
      className={`ag-event ag-${item.category}${leg ? " ag-leg" : ""}${container === "region" ? " ag-region-visit" : ""}`}
      data-minute={start}
      data-leg-segment={span.legSegment}
      data-style={cards.style}
      style={{ ...(list ? {} : cardStyle), ...itemColor(agenda, item) }}
      data-held={held === item.id}
      data-lifted={lifted === item.id}
      data-moving={!!container && !list && dropTarget?.sourceId === item.id}
      {...(!leg || span.legSegment === "first" || span.legSegment === "only" ? dragProps(item) : {})}
    >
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
        <div
          className="ag-event-title"
          tabIndex={container && !list ? 0 : undefined}
          role="group"
          aria-label={label}
        >
          {content}
          {item.conflict && <span className="ag-sr">Time conflict</span>}
        </div>
      )}
      {container && !list && (
        <span className="ag-visit-focus">
          {title} · {time}
        </span>
      )}
      {canResize && held === item.id && <ResizeHandle agenda={agenda} span={span} edge="start" />}
      {canResize && !leg && <ResizeHandle agenda={agenda} span={span} />}
    </article>
  );
}
