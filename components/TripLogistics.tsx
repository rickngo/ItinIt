import { BedDouble, CircleDashed, Check, Plus } from "lucide-react";
import {
  formatDate,
  endpointLabel,
  formatTime,
  tripDays,
  type Trip,
  type Item,
} from "@/lib/model";
import { itemIcon } from "./itemIcons";

type SectionProps = {
  trip: Trip;
  onEdit: (id: string) => void;
  disabled: boolean;
};

export function Accommodation({
  trip,
  onEdit,
  disabled,
  onAdd,
  workingDay,
}: SectionProps & { workingDay: string; onAdd: (day: string) => void }) {
  const nights = tripDays(trip).filter(
    (date) => date < trip.endDate || trip.stays.some((s) => s.checkOut > date),
  );
  const hotels = new Map(trip.activities.map((a) => [a.id, a.name]));
  const coverage = nights.map((day) => {
    const stays = trip.stays.filter(
      (s) => s.checkIn <= day && day < s.checkOut,
    );
    const booked = stays.some((s) => s.bookings.length > 0);
    return { day, stays, booked };
  });
  const bookedCount = coverage.filter((n) => n.booked).length;
  return (
    <section className="logistics">
      <header>
        <div>
          <h2>Nightly stays</h2>
          <p>
            {coverage.length
              ? `${bookedCount} of ${coverage.length} nights booked`
              : "No overnight stay expected for this day trip."}
          </p>
        </div>
        <button
          className="outline-new"
          disabled={disabled}
          onClick={() => onAdd(workingDay)}
        >
          <Plus size={15} />
          Add stay
        </button>
      </header>
      {coverage.length > 0 && (
        <ol className="night-flow">
          {coverage.map(({ day, stays, booked }) => {
            const StatusIcon = booked
              ? Check
              : stays.length
              ? BedDouble
              : CircleDashed;
            return (
              <li
                key={day}
                className={
                  booked ? "booked" : stays.length ? "tentative" : "missing"
                }
              >
                <span className="night-marker">
                  <StatusIcon size={16} />
                </span>
                <div>
                  <time dateTime={day}>
                    {formatDate(day, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </time>
                  <strong>
                    {booked
                      ? "Booked"
                      : stays.length
                      ? "Planned"
                      : "Needs accommodation"}
                  </strong>
                  {stays.map((stay) => (
                    <button
                      className="stay-name"
                      disabled={disabled}
                      onClick={() => onEdit(stay.id)}
                      key={stay.id}
                    >
                      {hotels.get(stay.activityId)}
                      {stays.length > 1 &&
                        (stay.bookings.length ? " · Booked" : " · Planned")}
                    </button>
                  ))}
                  {!stays.length && (
                    <button
                      className="stay-name"
                      aria-label={`Add stay for ${day}`}
                      disabled={disabled}
                      onClick={() => onAdd(day)}
                    >
                      Choose a stay
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function Transport({
  entries,
  onAdd,
  onEdit,
  disabled,
}: {
  entries: Item[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  disabled: boolean;
}) {
  const legs = entries
    .filter(
      (i) => i.kind === "visit" && i.category === "transport" && !i.options,
    )
    .sort(
      (a, b) =>
        Date.parse(a.departure!.instant) - Date.parse(b.departure!.instant),
    );
  return (
    <section className="logistics">
      <header>
        <div>
          <h2>Transport legs</h2>
          <p>
            {legs.length
              ? `${legs.length} scheduled ${legs.length === 1 ? "leg" : "legs"}`
              : "Add a leg to plan a departure and arrival."}
          </p>
        </div>
        <button className="primary" disabled={disabled} onClick={onAdd}>
          <Plus size={16} />
          Add leg
        </button>
      </header>
      {legs.length > 0 && (
        <ul className="leg-list">
          {legs.map((leg) => {
            const Icon = itemIcon(leg.category, leg.subcategory);
            return (
              <li key={leg.id}>
                <button disabled={disabled} onClick={() => onEdit(leg.id)}>
                  <span className="leg-icon">
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>
                      {leg.route
                        ? `${leg.route.from} → ${leg.route.to}`
                        : leg.title}
                    </strong>
                    <small>{leg.route ? leg.title : leg.location}</small>
                  </span>
                  <span className="leg-time">
                    {leg.landing && leg.departure ? (
                      <>
                        <small>
                          Departs · {endpointLabel(leg.departure)}
                        </small>
                        <small>
                          Arrives · {endpointLabel(leg.landing)}
                        </small>
                      </>
                    ) : (
                      <>
                        <time>
                          {formatDate(leg.date!, {
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                        <small>
                          {formatTime(leg.time!)} – {formatTime(leg.endTime!)}
                          {Number(leg.endTime!.slice(0, 2)) >= 24
                            ? " (+1 day)"
                            : ""}
                        </small>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
