import type { Dispatch, DragEvent, RefObject, SetStateAction } from "react";
import { GripVertical, Moon, Plus, TrainFront } from "lucide-react";
import { type coverage, dateRange, type Dates, nightCount, stayWord } from "@/lib/accommodation";
import { addDays, daysBetween, formatDate, type HotelStay, stayStatus, type Trip } from "@/lib/model";
import { ACTIVITY_DRAG_TYPE, draggedActivity } from "../agenda/agendaDrag";
import { checkInNotes, CheckOuts, NightCopy, stayTitle } from "./NightCopy";

export type Night = ReturnType<typeof coverage>[number];
/** The stay being dragged, by its first or last night or as a whole. */
export type NightDrag = { stay: HotelStay; edge: "start" | "end" | "move"; day: string };

/** The edge of a stay, for changing its first or last night. */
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

/** One night: a stay that can be dragged to other dates, or a place to add one. */
export function NightCell({
  day,
  night,
  stay,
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
  stay?: HotelStay;
  /** Hotels to mark as checked out of on this day. */
  checkOuts: string[];
  trip: Trip;
  disabled: boolean;
  dragRef: RefObject<NightDrag | null>;
  target: string;
  setTarget: Dispatch<SetStateAction<string>>;
  onAdd: (day: string, property?: string) => void;
  onEdit: (id: string) => void;
  onDates: (id: string, dates: Dates) => void;
}) {
  const { override, leg } = night;
  const status = stay ? stayStatus(stay) : night.status;
  const gap = status === "Needs accommodation";
  const notes = stay?.checkIn === day ? checkInNotes(stay) : {};
  function grab(event: DragEvent, stay: HotelStay, edge: NightDrag["edge"]) {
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
        const hotel = e.dataTransfer.getData(ACTIVITY_DRAG_TYPE);
        if (trip.activities.some((a) => a.id === hotel && a.kind === "hotel")) return onAdd(day, hotel);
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
            ? (stay.comparing ? status : stayTitle(trip, stay).title) + " · " + formatDate(day)
            : "Add stay for " + day
        }
        aria-description={[
          formatDate(day),
          status,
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
        <time dateTime={day}>{formatDate(day, { weekday: "short", month: "short", day: "numeric" })}</time>
        {stay ? (
          <NightCopy trip={trip} stay={stay} day={day} checkOuts={checkOuts} />
        ) : (
          <span className="night-copy">
            <CheckOuts names={checkOuts} />
            <b>{gap ? "Add stay" : stayWord(status)}</b>
            <span>
              {gap ? (
                <Plus size={16} />
              ) : status === "In transit" ? (
                <TrainFront size={16} />
              ) : (
                <Moon size={16} />
              )}
              {gap
                ? stayWord(status)
                : override?.reason ||
                  (status === "In transit" && leg?.route ? leg.route.from + " → " + leg.route.to : "Change")}
            </span>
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
