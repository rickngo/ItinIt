import { Moon, Plus, TrainFront } from "lucide-react";
import { dateRange, type Dates, nightsLabel, stayWord } from "@/lib/accommodation";
import { addDays, formatDate, type HotelStay, stayStatus, type Trip } from "@/lib/model";
import type { Night } from "./NightCell";
import { checkInNotes, StayStatus, stayTitle } from "./NightCopy";

type Row = Dates & { stay?: HotelStay; night: Night };

/** One row for each stay, and one for the nights between them that still need one. */
function rowsOf(nights: Night[]): Row[] {
  const rows: Row[] = [];
  const listed = new Set<string>();
  for (const night of nights) {
    const { day, stays, status } = night;
    const next = addDays(day, 1);
    const last = rows.at(-1);
    for (const stay of stays) {
      if (listed.has(stay.id)) continue;
      listed.add(stay.id);
      rows.push({ stay, night, checkIn: stay.checkIn, checkOut: stay.checkOut });
    }
    if (stays.length) continue;
    const gap = status === "Needs accommodation";
    if (gap && last && !last.stay && last.checkOut === day && last.night.status === status)
      last.checkOut = next;
    else rows.push({ night, checkIn: day, checkOut: next });
  }
  return rows;
}

/** The nights of a trip on a phone, where a night has no room for a column of its own. */
export function StayRows({
  trip,
  nights,
  selected,
  disabled,
  onAdd,
  onEdit,
}: {
  trip: Trip;
  nights: Night[];
  selected?: string;
  disabled: boolean;
  onAdd: (day: string) => void;
  onEdit: (id: string) => void;
}) {
  return (
    <ol className="stay-rows" aria-label="Nights">
      {rowsOf(nights).map(({ stay, night, ...dates }) => {
        const status = stay ? stayStatus(stay) : night.status;
        const gap = status === "Needs accommodation";
        const { title, area } = stay ? stayTitle(trip, stay) : { title: undefined, area: undefined };
        const { warning, total } = stay ? checkInNotes(stay) : {};
        const route = status === "In transit" && night.leg?.route;
        const reason = night.override?.reason || (route && route.from + " → " + route.to);
        const Icon = gap ? Plus : status === "In transit" ? TrainFront : Moon;
        return (
          <li
            key={stay?.id ?? dates.checkIn}
            className="night-segment"
            data-stay={stay?.id}
            data-status={status}
            data-selected={!!stay && selected === stay.id}
          >
            <div data-night={dates.checkIn}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => (stay ? onEdit(stay.id) : onAdd(dates.checkIn))}
              >
                <span className="night-copy">
                  <b>
                    {stay ? title : gap ? "Add stay" : stayWord(status)}
                    {area && <small>{area}</small>}
                  </b>
                  <span>
                    {stay ? (
                      <StayStatus stay={stay} />
                    ) : (
                      <>
                        <Icon size={16} aria-hidden="true" />
                        {gap ? stayWord(status) : reason || "Change"}
                      </>
                    )}
                  </span>
                  <span>
                    {dates.checkOut === addDays(dates.checkIn, 1) && !stay
                      ? formatDate(dates.checkIn)
                      : dateRange(dates)}{" "}
                    · {nightsLabel(dates)}
                  </span>
                  {total && <span>{total}</span>}
                  {warning && <strong className="booking-warning">{warning}</strong>}
                </span>
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
