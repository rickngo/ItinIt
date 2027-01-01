import type { Dispatch, DragEvent, RefObject, SetStateAction } from "react";
import { GripVertical, Moon, Plus, TrainFront } from "lucide-react";
import { type coverage, dateRange, type Dates, nightCount, type withoutStay } from "@/lib/stays";
import {
  type ActivityId,
  type StayId,
  type TravelerId,
  addDays,
  daysBetween,
  formatDate,
  type Stay,
  stayStatus,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { ACTIVITY_DRAG_TYPE, draggedActivity } from "../agenda/agendaDrag";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { PeopleTogether } from "../travelers/PeopleMarks";
import { checkInNotes, CheckOuts, NightCopy, stayTitle } from "./NightCopy";

export type Night = ReturnType<typeof coverage>[number] & {
  /** With everyone shown: who has no stay, for each reason. */
  without?: ReturnType<typeof withoutStay>;
};
export type NightDrag = { stay: Stay; edge: "start" | "end" | "move"; day: string };

function NightHandle({ edge, grab }: { edge: "start" | "end"; grab: (event: DragEvent) => void }) {
  return (
    <span
      className={"night-handle " + edge}
      data-hint={edge === "start" ? "Change first night" : "Change last night"}
      draggable
      onDragStart={grab}
    >
      <GripVertical size={14} />
    </span>
  );
}

export function NightCell({
  day,
  night,
  stay,
  people,
  dated = true,
  checkOuts,
  trip,
  disabled,
  dragRef,
  target,
  setTarget,
  onAdd,
  onEdit,
  onDates,
}: {
  day: string;
  night: Night;
  stay?: Stay;
  /** Left out when it is everyone. */
  people?: TravelerId[];
  dated?: boolean;
  checkOuts: string[];
  trip: Trip;
  disabled: boolean;
  dragRef: RefObject<NightDrag | null>;
  target: string;
  setTarget: Dispatch<SetStateAction<string>>;
  onAdd: (day: string, placeToStay?: ActivityId) => void;
  onEdit: (id: StayId) => void;
  onDates: (id: StayId, dates: Dates) => void;
}) {
  const labels = useItineraryNames();
  const { leg, override } = night;
  const circles = people && <PeopleTogether trip={trip} ids={people} fit={5} />;
  const status = stay ? stayStatus(stay) : night.status;
  const gap = status === "No stay yet";
  const notes = stay?.checkIn === day ? checkInNotes(stay) : {};
  function grab(event: DragEvent, stay: Stay, edge: NightDrag["edge"]) {
    event.dataTransfer.setData("text/plain", stay.id);
    dragRef.current = { stay, edge, day };
  }
  return (
    <div
      data-night={day}
      data-target={target === day}
      onDragEnd={() => {
        dragRef.current = null;
        setTarget("");
      }}
      onDragOver={(e) => {
        if (disabled || (!dragRef.current && !draggedActivity())) return;
        e.preventDefault();
        setTarget(day);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget("");
      }}
      onDrop={(e) => {
        e.preventDefault();
        setTarget("");
        if (disabled) return;
        const dropped = e.dataTransfer.getData(ACTIVITY_DRAG_TYPE);
        const placeToStay = trip.activities.find((a) => a.id === dropped && a.kind === "stay");
        if (placeToStay) return onAdd(day, placeToStay.id);
        if (!dragRef.current) return;
        const { stay, edge, day: source } = dragRef.current;
        const checkIn = addDays(stay.checkIn, daysBetween(source, day));
        const dates =
          edge === "start"
            ? { checkIn: day, checkOut: stay.checkOut }
            : edge === "end"
              ? { checkIn: stay.checkIn, checkOut: addDays(day, 1) }
              : { checkIn, checkOut: addDays(checkIn, nightCount(stay)) };
        if (dates.checkIn < dates.checkOut) onDates(stay.id, dates);
      }}
    >
      <button
        disabled={disabled}
        aria-label={
          stay
            ? (!stay.primaryActivityId ? status : stayTitle(trip, stay).title) + " · " + formatDate(day)
            : "Add stay for " + day
        }
        aria-description={[
          formatDate(day),
          status,
          people && travelerNames(trip, people, undefined, labels),
          !stay && override?.reason,
          stay && dateRange(stay),
          notes.warning,
          notes.total,
          ...checkOuts.map((name) => "Check out " + name),
        ]
          .filter(Boolean)
          .join(" · ")}
        onClick={() => (stay ? onEdit(stay.id) : onAdd(day))}
        draggable={!!stay && !disabled}
        onDragStart={(e) => {
          if (stay) grab(e, stay, "move");
        }}
      >
        {dated && (
          <time dateTime={day}>{formatDate(day, { weekday: "short", month: "short", day: "numeric" })}</time>
        )}
        {stay ? (
          <NightCopy trip={trip} stay={stay} day={day} checkOuts={checkOuts}>
            {circles}
          </NightCopy>
        ) : (
          <span className="night-copy">
            <CheckOuts names={checkOuts} />
            <b>{gap ? "Add stay" : status}</b>
            <span>
              {gap ? (
                <Plus size={16} />
              ) : status === "In transit" ? (
                <TrainFront size={16} />
              ) : (
                <Moon size={16} />
              )}
              {gap
                ? status
                : override?.reason ||
                  (status === "In transit" && leg?.route ? leg.route.from + " → " + leg.route.to : "Change")}
            </span>
            {circles}
          </span>
        )}
      </button>
      {!disabled && stay?.checkIn === day && (
        <NightHandle edge="start" grab={(e) => grab(e, stay, "start")} />
      )}
      {!disabled && stay?.checkOut === addDays(day, 1) && (
        <NightHandle edge="end" grab={(e) => grab(e, stay, "end")} />
      )}
    </div>
  );
}
