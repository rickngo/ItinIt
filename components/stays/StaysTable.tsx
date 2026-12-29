import { LogIn, Moon, Plus, TrainFront } from "lucide-react";
import { formatDate, guests, type Stay, travelerNames, type Trip } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { PeopleTogether } from "../travelers/PeopleMarks";
import { DayTable, type DayTableRow } from "../ui/lists/DayTable";
import { checkInNotes, StayStatus, stayTitle } from "./NightCopy";
import type { NightsProps } from "./NightStrip";

const withoutIcons = { "No stay yet": Plus, "In transit": TrainFront, "No stay needed": Moon };

function StayName({
  trip,
  stay,
  disabled,
  open,
}: {
  trip: Trip;
  stay: Stay;
  disabled: boolean;
  open: () => void;
}) {
  const { title, area } = stayTitle(trip, stay);
  const { warning, total } = checkInNotes(stay);
  return (
    <button type="button" disabled={disabled} onClick={open}>
      <b>{title}</b>
      {area && <span>{area}</span>}
      <span className="day-table-note">
        <StayStatus stay={stay} />
      </span>
      {warning && <strong className="booking-warning">{warning}</strong>}
      {total && <span className="day-table-note">{total}</span>}
    </button>
  );
}

/** A row for each stay, with who is there on which night. */
export function StaysTable({ trip, nights, disabled, selected, onEdit, onAdd }: NightsProps) {
  const labels = useItineraryNames();
  const byDay = new Map(nights.map((night) => [night.day, night]));
  const stays = [...new Set(nights.flatMap((night) => night.stays))];
  const rows: DayTableRow[] = stays.map((stay) => ({
    id: stay.id,
    stay: stay.id,
    selected: selected === stay.id,
    heading: <StayName trip={trip} stay={stay} disabled={disabled} open={() => onEdit(stay.id)} />,
    cell: (day) =>
      stay.checkIn <= day &&
      day < stay.checkOut && (
        <span className="day-table-who">
          {stay.checkIn === day && <LogIn size={14} role="img" aria-label="Check in" data-hint="Check in" />}
          <PeopleTogether trip={trip} ids={guests(trip, stay)} fit={5} />
        </span>
      ),
  }));
  for (const [status, Icon] of Object.entries(withoutIcons)) {
    const groups = (day: string) => byDay.get(day)?.without?.filter((group) => group.status === status) ?? [];
    if (!nights.some(({ day }) => groups(day).length)) continue;
    rows.push({
      id: status,
      gap: true,
      heading: <b>{status}</b>,
      cell: (day) =>
        groups(day).length > 0 &&
        groups(day).map(({ ids, override }) => {
          const names = travelerNames(trip, ids, undefined, labels);
          return (
            <button
              key={ids.join()}
              type="button"
              disabled={disabled}
              aria-label={`${status === "No stay yet" ? "Add stay" : status} for ${names} · ${formatDate(day)}`}
              onClick={() => onAdd(day, undefined, ids)}
            >
              <span className="day-table-who">
                <Icon size={16} aria-hidden="true" />
                <PeopleTogether trip={trip} ids={ids} fit={5} />
              </span>
              {override?.reason && <span className="day-table-note">{override.reason}</span>}
            </button>
          );
        }),
    });
  }
  return <DayTable label="Stays" heading="Place to stay" days={nights.map((n) => n.day)} rows={rows} />;
}
