import { Fragment } from "react";
import { Moon, Plus, TrainFront } from "lucide-react";
import { dateRange, type Dates, datesOf, nightsLabel } from "@/lib/stays";
import { type TravelerId, addDays, formatDate, guests, type Stay, stayStatus, type Trip } from "@/lib/model";
import { inParts, PeopleTogether } from "../travelers/PeopleMarks";
import type { Night } from "./NightCell";
import type { NightsProps } from "./NightStrip";
import { checkInNotes, StayStatus, stayTitle } from "./NightCopy";

type Row = Dates & { stay?: Stay; night: Night; people?: TravelerId[] };

const same = (a?: string[], b?: string[]) => a?.join() === b?.join();

function rowsOf(trip: Trip, nights: Night[], byNight?: boolean): Row[] {
  const rows: Row[] = [];
  const listed = new Set<string>();
  const some = (ids: TravelerId[]) => (inParts(trip, ids) ? ids : undefined);
  for (const night of nights) {
    const { day, stays, without } = night;
    const next = addDays(day, 1);
    for (const stay of stays) {
      if (listed.has(stay.id)) continue;
      if (!byNight) listed.add(stay.id);
      const people = without && some(guests(trip, stay));
      rows.push({ stay, night, people, ...(byNight ? { checkIn: day, checkOut: next } : datesOf(stay)) });
    }
    const gaps = without
      ? without.map(({ ids, ...info }) => ({ night: { ...night, ...info }, people: some(ids) }))
      : stays.length
        ? []
        : [{ night, people: undefined }];
    for (const gap of gaps) {
      const last = rows.findLast(
        (row) =>
          !row.stay &&
          row.checkOut === day &&
          row.night.status === "No stay yet" &&
          same(row.people, gap.people),
      );
      if (last && !byNight && gap.night.status === "No stay yet") last.checkOut = next;
      else rows.push({ ...gap, checkIn: day, checkOut: next });
    }
  }
  return rows;
}

export function StayRows({
  trip,
  nights,
  byNight,
  selected,
  disabled,
  onAdd,
  onEdit,
}: Omit<NightsProps, "onDates" | "onDeparture"> & { byNight?: boolean }) {
  return (
    <ol className="stay-rows" aria-label="Nights">
      {rowsOf(trip, nights, byNight).map(({ stay, night, people, ...dates }, index, rows) => {
        const status = stay ? stayStatus(stay) : night.status;
        const gap = status === "No stay yet";
        const { title, area } = stay ? stayTitle(trip, stay) : { title: undefined, area: undefined };
        const { warning, total } =
          stay && (!byNight || stay.checkIn === dates.checkIn) ? checkInNotes(stay) : {};
        const route = status === "In transit" && night.leg?.route;
        const reason = night.override?.reason || (route && route.from + " → " + route.to);
        const Icon = gap ? Plus : status === "In transit" ? TrainFront : Moon;
        return (
          <Fragment key={[stay?.id, dates.checkIn, people].join()}>
            {byNight && rows[index - 1]?.checkIn !== dates.checkIn && (
              <li className="night-date">
                <time dateTime={dates.checkIn}>
                  {formatDate(dates.checkIn, { weekday: "short", month: "short", day: "numeric" })}
                </time>
              </li>
            )}
            <li
              className="night-segment"
              data-stay={stay?.id}
              data-status={status}
              data-selected={!!stay && selected === stay.id}
            >
              <div data-night={dates.checkIn}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => (stay ? onEdit(stay.id) : onAdd(dates.checkIn, undefined, people))}
                >
                  <span className="night-copy">
                    <b>
                      {stay ? title : gap ? "Add stay" : status}
                      {area && <small>{area}</small>}
                    </b>
                    <span>
                      {stay ? (
                        <StayStatus stay={stay} />
                      ) : (
                        <>
                          <Icon size={16} aria-hidden="true" />
                          {gap ? status : reason || "Change"}
                        </>
                      )}
                    </span>
                    {!byNight && (
                      <span>
                        {dates.checkOut === addDays(dates.checkIn, 1) && !stay
                          ? formatDate(dates.checkIn)
                          : dateRange(dates)}{" "}
                        · {nightsLabel(dates)}
                      </span>
                    )}
                    {total && <span>{total}</span>}
                    {warning && <strong className="booking-warning">{warning}</strong>}
                    {people && <PeopleTogether trip={trip} ids={people} fit={5} />}
                  </span>
                </button>
              </div>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
