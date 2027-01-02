"use client";

import { clockLabel, duringTrip, minuteTime } from "@/lib/model";
import { dayWords } from "../../ui/dayName";
import { type CSSProperties, type MouseEvent, useState } from "react";
import { MapPinPlus } from "lucide-react";
import { TrainPlus } from "../../ui/marks/toolIcons";
import { AddWindow } from "../../adding/parts";
import { durationLabel } from "../cards/AgendaCard";
import { type Gap, gapLocation, openLabel, type SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { useGapTouch } from "../dragging/useGapTouch";
import { useAnchor } from "../../ui/hooks/useAnchor";

type Add = { minute: number; startNaming?: boolean };

function gapMinute(agenda: AgendaState, { start, end }: Gap, event: MouseEvent<HTMLElement>) {
  const { hourHeight, list, timeAtY } = agenda;
  const byKeyboard = event.type === "click" ? !event.detail : event.button !== 2 && !event.ctrlKey;
  const column = event.currentTarget.closest("[data-ag-day]");
  return list || byKeyboard || !column || ((end - start) / 60) * hourHeight < 24
    ? start
    : Math.max(start, Math.min(end - 1, timeAtY(column, event.clientY)));
}

const canFill = ({ canAdd, list, showAdd, trip }: AgendaState, day: string) =>
  (list ? showAdd : canAdd) && duringTrip(trip, day);

function dragsPlans({ canMove, dragProps, list }: AgendaState, period?: SeparatePlansSpan) {
  if (list || !period?.first) return {};
  const { separatePlans } = period;
  return { "data-separate-plans": canMove ? separatePlans.id : undefined, ...dragProps(separatePlans) };
}

function GapTools({
  agenda,
  day,
  gap,
  free,
  open,
  anchor,
  add,
}: {
  agenda: AgendaState;
  day: string;
  gap: Gap;
  free: string;
  open: boolean;
  anchor: string;
  add: (adding: Add) => void;
}) {
  const { canAdd, list, onTransport, pressClosesStops } = agenda;
  const { start, end, before, after } = gap;
  const duration = durationLabel(end - start);
  return (
    <>
      <button
        type="button"
        className="ag-add-gap"
        style={{ "--menu-anchor": anchor } as CSSProperties}
        aria-haspopup="true"
        aria-expanded={open}
        disabled={!canAdd}
        aria-label={`Choose activity on ${dayWords(day)} at ${clockLabel(start)} · ${duration} gap`}
        onClick={(event) => {
          if (!pressClosesStops()) add({ minute: gapMinute(agenda, gap, event) });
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
        aria-label={`New activity on ${dayWords(day)} at ${clockLabel(start)}`}
        onClick={(event) => add({ minute: gapMinute(agenda, gap, event), startNaming: true })}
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
          aria-label={`Add transport on ${dayWords(day)} at ${clockLabel(start)}`}
          onClick={() =>
            onTransport(day, minuteTime(start), gapLocation(before, "to"), gapLocation(after, "from"))
          }
        >
          <TrainPlus size={14} />
          <span>Add transport</span>
        </button>
      )}
    </>
  );
}

export function DayGap({
  agenda,
  day,
  gap,
  period,
  raised = false,
}: {
  agenda: AgendaState;
  day: string;
  gap: Gap;
  period?: SeparatePlansSpan;
  raised?: boolean;
}) {
  const { dayStart, dropTarget, pressClosesStops, hourHeight, list, onMenu, onTransport, settings } = agenda;
  const anchor = useAnchor("--gap");
  const [adding, add] = useState<Add>();
  const open = !!adding;
  const {
    gap: box,
    touch,
    shown,
    noteTouch,
    onClickCapture,
  } = useGapTouch({
    list,
    opensChoices: !!settings.phone && !list,
    pressAlreadyUsed: pressClosesStops,
  });
  const { start, end, before, after } = gap;
  const editable = canFill(agenda, day);
  if (!list && !editable) return null;
  const minutes = end - start;
  const duration = durationLabel(minutes);
  const short = minutes < 15;
  const label = period ? "" : openLabel(gap);
  const free = label || duration + " gap";
  return (
    <>
      <div
        ref={box}
        className="ag-gap"
        data-touch={touch}
        data-shown={shown}
        data-separate={!!period}
        data-raised={raised}
        {...dragsPlans(agenda, period)}
        data-minute={start}
        data-short={short}
        data-open={open}
        data-last={!after}
        data-drop={list && dropTarget?.day === day && dropTarget.minute === start}
        data-tools={before && after && onTransport ? 2 : 1}
        onContextMenu={(event) =>
          onMenu(event, { kind: "freeTime", day, minute: gapMinute(agenda, gap, event), before, after })
        }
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
                top: ((start - dayStart) / 60) * hourHeight,
                height: (minutes / 60) * hourHeight,
              }
        }
      >
        {editable ? (
          <GapTools agenda={agenda} day={day} gap={gap} free={free} open={open} anchor={anchor} add={add} />
        ) : (
          <span>{free}</span>
        )}
      </div>
      {open && (
        <AddWindow
          day={day}
          {...adding}
          near={[before?.item, after?.item]}
          anchor={anchor}
          onClose={() => add(undefined)}
        />
      )}
    </>
  );
}
