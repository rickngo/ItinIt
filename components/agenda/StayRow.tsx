"use client";

import { BedDouble, Plus } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { CompactItem } from "./CompactItem";
import type { AgendaState } from "./useAgenda";

/** Where the group sleeps each night, split by day with check-in and check-out. */
export function StayRow({ agenda }: { agenda: AgendaState }) {
  const { allowDrop, canAdd, days, drop, dropTarget, onAdd, overnights, showAdd, stays, trip } = agenda;
  return (
    <div className="ag-row ag-strip ag-stays">
      <div className="ag-gutter ag-label">
        <BedDouble size={16} aria-hidden="true" />
        <span>Stay</span>
      </div>
      {days.map((day) => {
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
        return (
          <div
            key={day}
            className={`ag-strip-cell ag-stay-cell${hasTransition && hasOngoing ? " ag-stay-mixed" : ""}`}
            data-ag-overnight={day}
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
            {!checkins.length && !hasOngoing && night && day >= trip.startDate && (
              <div className={"ag-stay-group " + (hasTransition ? "ag-stay-checkin" : "ag-stay-ongoing")}>
                {showAdd ? (
                  <button
                    className="ag-empty"
                    type="button"
                    disabled={!canAdd}
                    onClick={() => onAdd?.(day, undefined, "hotel")}
                  >
                    {night.status === "Needs accommodation" ? (
                      <>
                        <Plus size={14} aria-hidden="true" /> Add stay
                      </>
                    ) : (
                      stayWord(night.status)
                    )}
                  </button>
                ) : (
                  <span className="ag-dash">
                    {night.status === "Needs accommodation" ? "—" : stayWord(night.status)}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
