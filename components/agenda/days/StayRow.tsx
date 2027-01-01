"use client";
import { dayMemo } from "./dayMemo";

import { Fragment, type ReactNode } from "react";
import { BedDouble, CircleDashed, Moon, Plus, TrainFront } from "lucide-react";
import { dateOf, type StayItem, travelerNames, zoneOf } from "@/lib/model";
import { withoutStay } from "@/lib/stays";
import { inParts } from "../../travelers/PeopleMarks";
import { CompactItem } from "../cards/CompactItem";
import { PeopleCount } from "../cards/PeopleCount";
import type { AgendaState, CalendarState } from "../useAgenda";
import { ShowMore, RowLabel } from "./FoldingRow";

const withoutIcons = { "No stay yet": CircleDashed, "In transit": TrainFront, "No stay needed": Moon };

type CellProps = { agenda: AgendaState; day: string };
type Line = { key: string; content: ReactNode };

function WithoutStay({
  agenda,
  group,
}: {
  agenda: AgendaState;
  group: ReturnType<typeof withoutStay>[number];
}) {
  const { ids, status } = group;
  const Icon = withoutIcons[status];
  return (
    <div className="ag-chip ag-without-stay" data-people={ids.join(" ")}>
      <button
        type="button"
        className="ag-chip-title"
        data-names
        aria-label={status}
        aria-description={travelerNames(agenda.trip, ids, undefined, agenda.labels)}
      >
        <Icon size={14} aria-hidden="true" />
        <span data-name>{status}</span>
        <PeopleCount count={ids.length} />
      </button>
    </div>
  );
}

function EmptyNight({ agenda, day }: CellProps) {
  const { canAdd, onAddStay, overnights, showAdd } = agenda;
  const status = overnights.get(dateOf(day))?.status;
  const missing = status === "No stay yet";
  if (!showAdd) return <span className="ag-dash">{missing ? "—" : status}</span>;
  return (
    <button className="ag-empty" type="button" disabled={!canAdd} onClick={() => onAddStay?.(day)}>
      {missing ? (
        <>
          <Plus size={14} aria-hidden="true" /> Add stay
        </>
      ) : (
        status
      )}
    </button>
  );
}

function dayStays(agenda: AgendaState, shown: string) {
  const { dates, overnights, overview, stays, trip } = agenda;
  const day = dateOf(shown);
  const leaves = dates.some((date) => date.day === shown && date.until !== undefined);
  const again = !!zoneOf(shown);
  const night = overnights.get(day);
  const line = (stay: StayItem, stayAction?: "Check in" | "Check out"): Line => ({
    key: stay.id,
    content: <CompactItem agenda={agenda} item={stay} night={day} stayAction={stayAction} />,
  });
  const settled = stays.filter((stay) => !stay.comparing);
  const checkouts = settled
    .filter((stay) => !again && stay.endDate === day)
    .map((stay) => line(stay, "Check out"));
  const checkins = settled.filter((stay) => stay.date === day).map((stay) => line(stay, "Check in"));
  const ongoing = stays
    .filter(
      (stay) =>
        stay.date &&
        stay.endDate &&
        (stay.date < day || (stay.comparing && stay.date === day)) &&
        day < stay.endDate,
    )
    .map((stay) => line(stay));
  if (leaves) return { checkouts, checkins: [], ongoing: [], without: [], empty: [] };
  const without = (overview && night ? withoutStay(trip, day) : [])
    .filter(({ ids }) => inParts(trip, ids))
    .map((group) => ({ key: group.ids.join(), content: <WithoutStay agenda={agenda} group={group} /> }));
  const unfilled = !checkins.length && !ongoing.length && !without.length && night && day >= trip.startDate;
  const empty = unfilled ? [{ key: "empty", content: <EmptyNight agenda={agenda} day={day} /> }] : [];
  return { checkouts, checkins, ongoing, without, empty };
}

const contents = (lines: Line[]) => lines.map(({ key, content }) => <Fragment key={key}>{content}</Fragment>);

function Group({ className, lines }: { className: string; lines: Line[] }) {
  return lines.length > 0 && <div className={className}>{contents(lines)}</div>;
}

export const StayCell = dayMemo(function StayCell({ agenda, day, open }: CellProps & { open: boolean }) {
  const { allowDrop, drop, dropTarget, onStays } = agenda;
  const { checkouts, checkins, ongoing, without, empty } = dayStays(agenda, day);
  const hasTransition = checkouts.length > 0 || checkins.length > 0;
  const tonightFirst = [...checkins, ...ongoing, ...without, ...empty, ...checkouts];
  return (
    <div
      className={`ag-strip-cell ag-stay-cell${hasTransition && ongoing.length ? " ag-stay-mixed" : ""}`}
      data-ag-overnight={day}
      data-ag-strip="stay"
      data-ag-strip-day={day}
      data-drop={dropTarget?.strip === "stay" && dropTarget.day === day}
      onDragOver={(event) => allowDrop(event, { day, strip: "stay" })}
      onDrop={(event) => drop(event, { day, strip: "stay" })}
    >
      {open ? (
        <>
          <Group className="ag-stay-group ag-stay-checkout" lines={checkouts} />
          <Group className="ag-stay-group ag-stay-checkin" lines={checkins} />
          <Group className="ag-stay-group ag-stay-ongoing" lines={ongoing} />
          <Group className="ag-stay-group" lines={without} />
          <Group
            className={"ag-stay-group " + (hasTransition ? "ag-stay-checkin" : "ag-stay-ongoing")}
            lines={empty}
          />
        </>
      ) : (
        <>
          {contents(tonightFirst.slice(0, 1))}
          <ShowMore count={tonightFirst.length - 1} day={day} onFold={onStays} />
        </>
      )}
    </div>
  );
});

export function StayRow({ agenda }: { agenda: CalendarState }) {
  const { days, onStays, settings } = agenda;
  const open = !settings.closedStays;
  return (
    <div className="ag-row ag-strip ag-stays" data-open={open}>
      <RowLabel icon={BedDouble} name="Stay" open={open} onFold={onStays} />
      {days.map((day) => (
        <StayCell key={day} agenda={agenda.onDay(day)} day={day} open={open} />
      ))}
    </div>
  );
}
