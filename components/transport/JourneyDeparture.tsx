import { Fragment } from "react";
import { ArrowRightLeft, CalendarDays, Ticket } from "lucide-react";
import { elapsedTime, formatDate, formatTime, localEndpoint } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { BookingMark } from "../ui/marks/BookingMark";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { bookingWarning, type JourneyRow, type Leg } from "./journeyRows";

// Use the offset in effect at this endpoint, including changes during a journey.
function offset(point: NonNullable<Leg["departure"]>) {
  return new Intl.DateTimeFormat("en", { timeZone: point.zone, timeZoneName: "shortOffset" })
    .formatToParts(new Date(point.instant))
    .find((part) => part.type === "timeZoneName")?.value;
}

function localClock(point: NonNullable<Leg["departure"]>, day?: string, zones = false) {
  const local = localEndpoint(point);
  return [local.date !== day && formatDate(local.date), formatTime(local.time), zones && offset(point)]
    .filter(Boolean)
    .join(" ");
}

function Endpoint({
  label,
  point,
  place,
  day,
  arrivalDay,
  zones,
}: {
  label: string;
  point?: Leg["departure"];
  place: string;
  day: string;
  arrivalDay?: string;
  zones: boolean;
}) {
  const local = point && localEndpoint(point);
  const date = local?.date ?? arrivalDay;
  return (
    <span className="journey-endpoint">
      <span className="journey-clock">
        {local && point ? (
          <>
            <time dateTime={point.instant}>{formatTime(local.time)}</time>
            {zones && <span data-hint={zoneName(local.zone)}>{offset(point)}</span>}
          </>
        ) : (
          <span>{label}</span>
        )}
        {date && date !== day && <span className="journey-date">{formatDate(date)}</span>}
      </span>
      <span>{place}</span>
    </span>
  );
}

function Connection({ previous, next, adjacent }: { previous: Leg; next: Leg; adjacent: boolean }) {
  const arrival = previous.arrival;
  const departure = next.departure;
  const zones = !!(arrival && departure && arrival.zone !== departure.zone);
  const to = previous.route.to;
  const from = next.route.from;
  const station = to === from ? "Change at " + from : "Change from " + to + " to " + from;
  const service = next.service || next.mode.name;
  const details: string[] = [];
  if (!adjacent) {
    details.push(
      "Arrive at " + to + (arrival ? " " + localClock(arrival, previous.date, zones) : " (time pending)"),
      "Continue from " + from,
    );
  } else {
    details.push(station);
  }
  if (adjacent && arrival && departure) {
    details.push(
      localClock(arrival, previous.date, zones) +
        " → " +
        localClock(departure, localEndpoint(arrival).date, zones),
      elapsedTime(arrival, departure) + " connection",
      service,
    );
  } else {
    if (adjacent)
      details.push(arrival ? "Arrive " + localClock(arrival, previous.date, zones) : "Arrival pending");
    details.push(
      service,
      departure ? "Depart " + localClock(departure, previous.date, zones) : "Departure pending",
    );
  }
  return (
    <span className="journey-note">
      <ArrowRightLeft size={16} aria-hidden="true" data-hint="Connection" />
      <span>{details.join(" · ")}</span>
    </span>
  );
}

export function JourneyDeparture({ row, zones }: { row: JourneyRow; zones: boolean }) {
  const { first, legs, title, modes, status, elapsed, remaining, adjacent } = row;
  const last = legs.at(-1)!;
  const booked = status === "Booked";
  const warn = row.warning;
  const changes = legs.length - 1;
  const service = first.service && first.service !== modes ? first.service : "";
  return (
    <>
      <span className="journey-service">
        <span className="leg-icon" data-hint={modes}>
          <ItemIcon kind="transport" subcategory={first.mode.subcategory} size={16} />
        </span>
        <span>
          <strong>{title}</strong>
          <small>{[modes, service].filter(Boolean).join(" · ")}</small>
        </span>
      </span>
      <Endpoint
        label="Depart"
        day={first.date}
        point={first.departure}
        zones={zones}
        place={first.route.from}
      />
      <span className="journey-duration">
        {elapsed ?? remaining}
        <span aria-hidden="true" />
        {!changes
          ? "Direct"
          : adjacent.every(Boolean)
            ? changes + (changes === 1 ? " change" : " changes")
            : legs.length + " parts"}
      </span>
      <Endpoint
        label="Arrive"
        day={first.date}
        point={last.arrival}
        arrivalDay={last.pending?.arrivalDate}
        zones={zones}
        place={last.route.to}
      />
      <span className="journey-status" data-state={warn ? "warning" : booked ? "booked" : "planned"}>
        {booked || warn ? <BookingMark mismatch={!!warn} /> : <CalendarDays size={16} aria-hidden="true" />}
        {status}
      </span>
      {legs.map((leg, i) => {
        const warning = bookingWarning([leg]);
        return (
          <Fragment key={leg.id}>
            {i > 0 && <Connection previous={legs[i - 1]!} next={leg} adjacent={!!adjacent[i - 1]} />}
            {warning && (
              <span className="journey-note booking-warning">
                <Ticket size={16} aria-hidden="true" />
                <span>
                  {warning} · Original ticket ·{" "}
                  {leg.reservedRoute ? leg.reservedRoute.from + " → " + leg.reservedRoute.to : leg.label}
                  {leg.ticket &&
                    " · " +
                      localClock(leg.ticket.start, undefined, true) +
                      " – " +
                      localClock(leg.ticket.end, localEndpoint(leg.ticket.start).date, true)}
                </span>
              </span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
