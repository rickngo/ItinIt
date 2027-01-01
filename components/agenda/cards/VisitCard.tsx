"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { areaLabel, formatTime, localEndpoint } from "@/lib/model";
import { itemIcon } from "../../ui/marks/itemIcons";
import { iconLabel, lookName, lookOf } from "../../ui/items";
import { CardContent, CardMarks, durationLabel } from "./AgendaCard";
import { CardTitle } from "./CardTitle";
import { visitInitials } from "./Initials";
import { ResizeHandle } from "./ResizeHandle";
import { duringResize, type Positioned, type Span } from "../agendaLayout";
import { itemColor } from "./itemColor";
import type { AgendaState } from "../useAgenda";
import { visitDetails, type VisitDetails } from "./visitDetails";

function LegContent({
  list,
  span,
  end,
  details,
  icon: Icon,
  initials,
}: {
  list: boolean;
  span: Positioned<Span>;
  end: number;
  details: VisitDetails;
  icon: LucideIcon;
  initials?: ReactNode;
}) {
  const { item, start } = span;
  const { bookingLabel, landing, leg, mismatch } = details;
  if (!leg || item.kind !== "leg") return null;
  return (
    <>
      <span className="ag-card-pin">
        <CardMarks
          booking={bookingLabel}
          mismatch={mismatch}
          conflict={item.conflict}
          attending={details.attending}
          initials={initials}
        />
        {(span.endpoint || span.legSegment === "middle") && (
          <span className="ag-event-meta">
            {span.endpoint === "departure"
              ? "Departs " + item.route.from
              : landing
                ? (item.landing ? "Lands at " : "Arrives at ") + item.route.to
                : "In transit"}
          </span>
        )}
        <span className="ag-event-name ag-activity-title">
          <Icon size={14} aria-hidden="true" data-hint={iconLabel(item.category, item.subcategory)} />
          <span data-name>{leg.route}</span>
        </span>
        <span className="ag-leg-times">
          <span className="ag-event-time">
            {leg.start && <span>{leg.start}</span>}{" "}
            {leg.other && <span className="ag-leg-other">{leg.other}</span>}{" "}
            {leg.end && <span>{leg.end}</span>}
          </span>
          <span className="ag-leg-duration">{leg.duration}</span>
        </span>
        {leg.differentClocks && (list || end - start >= 80) && (
          <span className="ag-leg-endpoints">
            Departs · {leg.departure}
            <br />
            Arrives · {leg.arrival}
          </span>
        )}
      </span>
      {!list && span.newZone && <span className="ag-new-zone">{span.newZone}</span>}
      {!list && !span.newZone && landing && span.legSegment === "last" && (
        <span className="ag-landing-time" aria-hidden="true">
          {item.route.to} · {formatTime(localEndpoint(item.arrival).time)}
        </span>
      )}
    </>
  );
}

export function VisitCard({
  agenda,
  span,
  baseline,
  container,
}: {
  agenda: AgendaState;
  span: Positioned<Span>;
  baseline?: number;
  container?: "region";
}) {
  const {
    canResize,
    cardMinimum,
    cards,
    dayStart,
    dragProps,
    dropTarget,
    held,
    lifted,
    list,
    onMenu,
    placement,
    preview,
  } = agenda;
  const { item } = span;
  const { start, end } = duringResize(span, preview);
  const shown = { ...span, start, end };
  const details = visitDetails(agenda, shown);
  const { title, time, location, decision, bookingLabel, mismatch, people, participants, leg, label } =
    details;
  const from = baseline ?? dayStart;
  const cardStyle = container ? placement(shown, from, 0, 2, 0) : placement(shown, from, cardMinimum(span));
  const icon = itemIcon(lookOf(item), item.subcategory);
  const initials = visitInitials(agenda, item);
  const content = leg ? (
    <LegContent initials={initials} list={list} span={span} end={end} details={details} icon={icon} />
  ) : (
    <CardContent
      settings={cards}
      icon={icon}
      iconLabel={iconLabel(lookOf(item), item.subcategory)}
      title={title}
      time={time}
      participants={participants}
      category={lookName(lookOf(item))}
      duration={durationLabel(end - start)}
      location={item.kind === "leg" ? location : areaLabel(item.region, item.subRegion)}
      attending={details.attending}
      initials={initials}
      conflict={item.conflict || (item.kind === "visit" && item.crossing)}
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
      onContextMenu={(event) => onMenu(event, { kind: "item", id: item.id })}
      data-moving={!!container && !list && dropTarget?.sourceId === item.id}
      {...(!leg || span.legSegment === "first" || span.legSegment === "only" ? dragProps(item) : {})}
    >
      <CardTitle
        agenda={agenda}
        item={item}
        label={label}
        reading={{ role: "group", "aria-label": label, tabIndex: container && !list ? 0 : undefined }}
      >
        {content}
      </CardTitle>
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
