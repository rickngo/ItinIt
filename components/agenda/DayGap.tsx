"use client";

import { TrainPlus } from "../ui/toolIcons";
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
  const { canAdd, pressClosesStops, from, hourHeight, list, onAdd, onTransport, showAdd, timeAtY, trip } =
    agenda;
  const { start, end, before, after } = gap;
  const editable = (list ? showAdd : canAdd) && day >= trip.startDate && day <= trip.endDate;
  if (!list && !editable) return null;
  const minutes = end - start;
  const duration = durationLabel(minutes);
  const short = minutes < 15;
  const label = separate ? "" : openLabel(gap);
  const content = list ? label || duration + " gap" : duration + " · Add activity";
  return (
    <div
      className="ag-gap"
      data-separate={separate}
      data-minute={start}
      data-short={short}
      onPointerMove={
        list
          ? undefined
          : (event) => {
              const target = event.currentTarget;
              target.style.setProperty(
                "--ag-pointer",
                event.clientY - target.getBoundingClientRect().top + "px",
              );
            }
      }
      onPointerLeave={(event) => event.currentTarget.style.removeProperty("--ag-pointer")}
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
            disabled={!canAdd}
            aria-label={`Add activity on ${day} at ${clockLabel(start)} · ${duration} gap`}
            onClick={(e) => {
              if (pressClosesStops()) return;
              const column = e.currentTarget.closest("[data-ag-day]");
              const at =
                list || !e.detail || !column || (minutes / 60) * hourHeight < 24
                  ? start
                  : Math.max(start, Math.min(end - 1, timeAtY(column, e.clientY)));
              onAdd?.(day, minuteTime(at));
            }}
          >
            <span>{content}</span>
          </button>
          {before && after && onTransport && (
            <button
              type="button"
              className="ag-transport-gap"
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
  );
}
