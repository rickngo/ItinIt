"use client";

import { memo } from "react";
import { BedDouble, CircleDashed, Moon, Plus, TrainFront } from "lucide-react";
import { travelerNames } from "@/lib/model";
import { withoutStay } from "@/lib/stays";
import { inParts } from "../../travelers/PeopleMarks";
import { CompactItem } from "../cards/CompactItem";
import { PeopleCount } from "../cards/PeopleCount";
import type { AgendaState, CalendarState } from "../useAgenda";

const withoutIcons = { "No stay yet": CircleDashed, "In transit": TrainFront, "No stay needed": Moon };

function WithoutStay({ agenda, groups }: { agenda: AgendaState; groups: ReturnType<typeof withoutStay> }) {
  const { labels, trip } = agenda;
  return groups.map(({ ids, status }) => {
    const Icon = withoutIcons[status];
    return (
      <div key={ids.join()} className="ag-chip ag-without-stay" data-people={ids.join(" ")}>
        <button
          type="button"
          className="ag-chip-title"
          data-names
          aria-label={status}
          aria-description={travelerNames(trip, ids, undefined, labels)}
        >
          <Icon size={14} aria-hidden="true" />
          <span data-name>{status}</span>
          <PeopleCount count={ids.length} />
        </button>
      </div>
    );
  });
}

export const StayCell = memo(function StayCell({ agenda, day }: { agenda: AgendaState; day: string }) {
  const { allowDrop, canAdd, drop, dropTarget, onAddStay, overnights, overview, showAdd, stays, trip } =
    agenda;
  const night = overnights.get(day);
  const checkouts = stays.filter((stay) => !stay.comparing && stay.endDate === day);
  const checkins = stays.filter((stay) => !stay.comparing && stay.date === day);
  const ongoing = stays.filter(
    (stay) =>
      stay.date &&
      stay.endDate &&
      (stay.date < day || (stay.comparing && stay.date === day)) &&
      day < stay.endDate,
  );
  const hasTransition = checkouts.length > 0 || checkins.length > 0;
  const hasOngoing = ongoing.length > 0;
  const without = overview && night ? withoutStay(trip, day).filter(({ ids }) => inParts(trip, ids)) : [];
  return (
    <div
      className={`ag-strip-cell ag-stay-cell${hasTransition && hasOngoing ? " ag-stay-mixed" : ""}`}
      data-ag-overnight={day}
      data-ag-strip="stay"
      data-ag-strip-day={day}
      data-drop={dropTarget?.strip === "stay" && dropTarget.day === day}
      onDragOver={(event) => allowDrop(event, { day, strip: "stay" })}
      onDrop={(event) => drop(event, { day, strip: "stay" })}
    >
      {checkouts.length > 0 && (
        <div className="ag-stay-group ag-stay-checkout">
          {checkouts.map((stay) => (
            <CompactItem key={stay.id} agenda={agenda} item={stay} night={day} stayAction="Check out" />
          ))}
        </div>
      )}
      {checkins.length > 0 && (
        <div className="ag-stay-group ag-stay-checkin">
          {checkins.map((stay) => (
            <CompactItem key={stay.id} agenda={agenda} item={stay} night={day} stayAction="Check in" />
          ))}
        </div>
      )}
      {hasOngoing && (
        <div className="ag-stay-group ag-stay-ongoing">
          {ongoing.map((stay) => (
            <CompactItem key={stay.id} agenda={agenda} item={stay} night={day} />
          ))}
        </div>
      )}
      {without.length > 0 && (
        <div className="ag-stay-group">
          <WithoutStay agenda={agenda} groups={without} />
        </div>
      )}
      {!checkins.length && !hasOngoing && !without.length && night && day >= trip.startDate && (
        <div className={"ag-stay-group " + (hasTransition ? "ag-stay-checkin" : "ag-stay-ongoing")}>
          {showAdd ? (
            <button className="ag-empty" type="button" disabled={!canAdd} onClick={() => onAddStay?.(day)}>
              {night.status === "No stay yet" ? (
                <>
                  <Plus size={14} aria-hidden="true" /> Add stay
                </>
              ) : (
                night.status
              )}
            </button>
          ) : (
            <span className="ag-dash">{night.status === "No stay yet" ? "—" : night.status}</span>
          )}
        </div>
      )}
    </div>
  );
});

export function StayRow({ agenda }: { agenda: CalendarState }) {
  return (
    <div className="ag-row ag-strip ag-stays">
      <div className="ag-gutter ag-label">
        <BedDouble size={16} role="img" aria-label="Stay" />
      </div>
      {agenda.days.map((day) => (
        <StayCell key={day} agenda={agenda.onDay(day)} day={day} />
      ))}
    </div>
  );
}
