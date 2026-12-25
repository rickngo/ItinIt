"use client";

import { type CSSProperties, type MouseEvent, useId, useState } from "react";
import { MapPinPlus } from "lucide-react";
import { TrainPlus } from "../ui/toolIcons";
import { ActivityChoices } from "./ActivityChoices";
import { durationLabel } from "./AgendaCard";
import { clockLabel, type Gap, gapLocation, minuteTime, openLabel } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";
import { useGapTouch } from "./useGapTouch";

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
    dropTarget,
    pressClosesStops,
    from,
    hourHeight,
    list,
    onAdd,
    onTransport,
    settings,
    showAdd,
    timeAtY,
    trip,
  } = agenda;
  const anchor = "--gap-" + useId().replace(/\W/g, "");
  const [choosing, choose] = useState<number>();
  const open = choosing !== undefined;
  const {
    gap: box,
    touch,
    shown,
    noteTouch,
    onClickCapture,
  } = useGapTouch({
    list,
    direct: !!settings.phone && !list,
    stopped: pressClosesStops,
  });
  const { start, end, before, after } = gap;
  const editable = (list ? showAdd : canAdd) && day >= trip.startDate && day <= trip.endDate;
  if (!list && !editable) return null;
  const minutes = end - start;
  const duration = durationLabel(minutes);
  const short = minutes < 15;
  const label = separate ? "" : openLabel(gap);
  const free = label || duration + " gap";
  /** Where the pointer is in the gap, or its start for the keyboard. */
  function pressed(event: MouseEvent<HTMLElement>) {
    const column = event.currentTarget.closest("[data-ag-day]");
    return list || !event.detail || !column || (minutes / 60) * hourHeight < 24
      ? start
      : Math.max(start, Math.min(end - 1, timeAtY(column, event.clientY)));
  }
  return (
    <>
      <div
        ref={box}
        className="ag-gap"
        data-touch={touch}
        data-shown={shown}
        data-separate={separate}
        data-minute={start}
        data-short={short}
        data-open={open}
        data-drop={list && dropTarget?.day === day && dropTarget.minute === start}
        data-tools={before && after && onTransport ? 2 : 1}
        onPointerDown={noteTouch}
        onClickCapture={onClickCapture}
        onPointerMove={(event) => {
          noteTouch(event);
          if (list || open || event.pointerType === "touch") return;
          const target = event.currentTarget;
          target.style.setProperty("--ag-pointer", event.clientY - target.getBoundingClientRect().top + "px");
        }}
        onPointerLeave={(event) =>
          !open && event.pointerType !== "touch" && event.currentTarget.style.removeProperty("--ag-pointer")
        }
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
              {list ? (
                <span>{free}</span>
              ) : (
                <>
                  <span className="ag-gap-length">{duration}</span>
                  <span className="ag-gap-choose">
                    Choose<span> activity</span>
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              className="ag-gap-tool"
              disabled={!canAdd}
              data-hint="New activity"
              aria-label={`New activity on ${day} at ${clockLabel(start)}`}
              onClick={(event) => onAdd?.(day, minuteTime(pressed(event)))}
            >
              <MapPinPlus size={14} />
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
          <span>{free}</span>
        )}
      </div>
      {open && (
        <ActivityChoices
          agenda={agenda}
          day={day}
          minute={choosing}
          near={[before?.item, after?.item]}
          anchor={anchor}
          onClose={() => choose(undefined)}
        />
      )}
    </>
  );
}
