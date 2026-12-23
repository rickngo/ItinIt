"use client";

import { type CSSProperties, type MouseEvent, useId, useState } from "react";
import { Plus } from "lucide-react";
import { TrainPlus } from "../ui/toolIcons";
import { ActivityChoices } from "./ActivityChoices";
import { durationLabel } from "./AgendaCard";
import { clockLabel, type Gap, gapLocation, minuteTime, openLabel } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** Free time between plans, with a way to fill it. */
export function DayGap({
  agenda,
  day,
  gap,
  separate = false,
}: {
  agenda: AgendaState;
  day: string;
  gap: Gap;
  separate?: boolean;
}) {
  const {
    canAdd,
    colors,
    pressClosesStops,
    from,
    hourHeight,
    items,
    list,
    onAdd,
    onMove,
    onTransport,
    showAdd,
    timeAtY,
    trip,
  } = agenda;
  const anchor = "--gap-" + useId().replace(/\W/g, "");
  const [choosing, choose] = useState<number>();
  const open = choosing !== undefined;
  const { start, end, before, after } = gap;
  const editable = (list ? showAdd : canAdd) && day >= trip.startDate && day <= trip.endDate;
  if (!list && !editable) return null;
  const minutes = end - start;
  const duration = durationLabel(minutes);
  const short = minutes < 15;
  const label = separate ? "" : openLabel(gap);
  const content = list ? label || duration + " gap" : duration + " · Choose activity";
  /** Where the pointer is in the gap, or its start for the keyboard. */
  function pressed(event: MouseEvent<HTMLElement>) {
    const column = event.currentTarget.closest("[data-ag-day]");
    return list || !event.detail || !column || (minutes / 60) * hourHeight < 24
      ? start
      : Math.max(start, Math.min(end - 1, timeAtY(column, event.clientY)));
  }
  const regionOf = (item: (typeof items)[number]) => ("region" in item && item.region) || "";
  const nearby = [before?.item, after?.item, ...items.filter((item) => item.date === day)]
    .map((item) => (item ? regionOf(item) : ""))
    .filter(Boolean);
  const placed = new Set([
    ...trip.dayIdeas.map((idea) => idea.activityId),
    ...trip.visits.flatMap(({ plan }) =>
      plan.kind === "activity" ? [plan.activityId] : plan.candidateActivityIds,
    ),
  ]);
  return (
    <>
      <div
        className="ag-gap"
        data-separate={separate}
        data-minute={start}
        data-short={short}
        data-open={open}
        onPointerMove={
          list || open
            ? undefined
            : (event) => {
                const target = event.currentTarget;
                target.style.setProperty(
                  "--ag-pointer",
                  event.clientY - target.getBoundingClientRect().top + "px",
                );
              }
        }
        onPointerLeave={(event) => !open && event.currentTarget.style.removeProperty("--ag-pointer")}
        style={
          list
            ? undefined
            : {
                top: (start / 60 - from) * hourHeight,
                height: (minutes / 60) * hourHeight,
              }
        }
      >
        {editable ? (
          <>
            <button
              type="button"
              className="ag-add-gap"
              style={{ "--menu-anchor": anchor } as CSSProperties}
              aria-haspopup="true"
              aria-expanded={open}
              disabled={!canAdd}
              aria-label={`Choose activity on ${day} at ${clockLabel(start)} · ${duration} gap`}
              onClick={(event) => {
                if (!pressClosesStops()) choose(pressed(event));
              }}
            >
              <span>{content}</span>
            </button>
            <button
              type="button"
              className="ag-gap-tool"
              disabled={!canAdd}
              data-hint="New activity"
              aria-label={`New activity on ${day} at ${clockLabel(start)}`}
              onClick={(event) => onAdd?.(day, minuteTime(pressed(event)))}
            >
              <Plus size={14} />
              <span>New activity</span>
            </button>
            {before && after && onTransport && (
              <button
                type="button"
                className="ag-gap-tool"
                disabled={!canAdd}
                data-hint="Add transport"
                aria-label={`Add transport on ${day} at ${clockLabel(start)}`}
                onClick={() =>
                  onTransport(day, minuteTime(start), gapLocation(before, "to"), gapLocation(after, "from"))
                }
              >
                <TrainPlus size={14} />
                <span>Add transport</span>
              </button>
            )}
          </>
        ) : (
          <span>{content}</span>
        )}
      </div>
      {open && (
        <ActivityChoices
          trip={trip}
          colors={colors}
          day={day}
          minute={choosing}
          nearby={nearby}
          placed={placed}
          anchor={anchor}
          onClose={() => choose(undefined)}
          onChoose={(id) => {
            choose(undefined);
            // The new card is already in view, so the calendar stays where it is.
            onMove?.(id, day, minuteTime(choosing), undefined, "drag");
          }}
        />
      )}
    </>
  );
}
