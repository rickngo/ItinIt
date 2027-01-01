import { Fragment } from "react";
import { ArrowRightLeft, CalendarDays, Ticket } from "lucide-react";
import {
  elapsedTime,
  formatDate,
  formatTime,
  localEndpoint,
  passengers,
  periodLabel,
  type Trip,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { inParts, PeopleTogether } from "../travelers/PeopleMarks";
import { BookingMark } from "../ui/marks/BookingMark";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { bookingWarning, type TransportRow, type LegDetails } from "./transportRows";
import { sure, lastOf } from "@/lib/sure";

function offset(point: NonNullable<LegDetails["departure"]>) {
  return new Intl.DateTimeFormat("en", { timeZone: point.zone, timeZoneName: "shortOffset" })
    .formatToParts(new Date(point.instant))
    .find((part) => part.type === "timeZoneName")?.value;
}

function localClock(point: NonNullable<LegDetails["departure"]>, day?: string, zones = false) {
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
  point?: LegDetails["departure"];
  place: string;
  day: string;
  arrivalDay?: string;
  zones: boolean;
}) {
  const local = point && localEndpoint(point);
  const date = local?.date ?? arrivalDay;
  return (
    <span className="transport-endpoint">
      <span className="transport-clock">
        {local ? (
          <>
            <time dateTime={point.instant}>{formatTime(local.time)}</time>
            {zones && <span data-hint={zoneName(local.zone)}>{offset(point)}</span>}
          </>
        ) : (
          <span>{label}</span>
        )}
        {date && date !== day && <span className="transport-date">{formatDate(date)}</span>}
      </span>
      <span>{place}</span>
    </span>
  );
}

function Connection({
  previous,
  next,
  adjacent,
}: {
  previous: LegDetails;
  next: LegDetails;
  adjacent: boolean;
}) {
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
    <span className="transport-note">
      <ArrowRightLeft size={16} aria-hidden="true" data-hint="Connection" />
      <span>{details.join(" · ")}</span>
    </span>
  );
}

export function TransportStatus({ row: { status, warning } }: { row: TransportRow }) {
  const booked = status === "Booked";
  return (
    <span className="transport-status" data-state={warning ? "warning" : booked ? "booked" : "planned"}>
      {booked || warning ? (
        <BookingMark mismatch={!!warning} />
      ) : (
        <CalendarDays size={16} aria-hidden="true" />
      )}
      {status}
    </span>
  );
}

const people = (trip: Trip, { legs }: TransportRow) =>
  trip.travelers.map((t) => t.id).filter((id) => legs.some((leg) => passengers(trip, leg).includes(id)));

export function TransportPeople({ trip, row }: { trip: Trip; row: TransportRow }) {
  const ids = people(trip, row);
  const varies = row.legs.some((leg) => passengers(trip, leg).length < ids.length);
  return (
    <span className="transport-people">
      <PeopleTogether trip={trip} ids={ids} fit={5} />
      {varies && <small>Varies by leg</small>}
    </span>
  );
}

export function TransportDeparture({ trip, row, zones }: { trip?: Trip; row: TransportRow; zones: boolean }) {
  const { first, legs, title, modes, elapsed, remaining, adjacent } = row;
  const last = lastOf(legs);
  const changes = legs.length - 1;
  const service = first.service && first.service !== modes ? first.service : "";
  return (
    <>
      <span className="transport-service">
        <span className="leg-icon" data-hint={modes}>
          <ItemIcon kind="transport" subcategory={first.mode.type} size={16} />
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
      <span className="transport-duration">
        {elapsed ?? remaining}
        <span aria-hidden="true" />
        {!changes
          ? "Direct"
          : adjacent.every(Boolean)
            ? changes + (changes === 1 ? " change" : " changes")
            : legs.length + " legs"}
      </span>
      <Endpoint
        label="Arrive"
        day={first.date}
        point={last.arrival}
        arrivalDay={last.pending?.arrivalDate}
        zones={zones}
        place={last.route.to}
      />
      <span className="transport-state">
        <TransportStatus row={row} />
        {trip && row.legs.some((leg) => inParts(trip, passengers(trip, leg))) && (
          <TransportPeople trip={trip} row={row} />
        )}
      </span>
      {legs.map((leg, i) => {
        const warning = bookingWarning([leg]);
        return (
          <Fragment key={leg.id}>
            {i > 0 && <Connection previous={sure(legs[i - 1])} next={leg} adjacent={!!adjacent[i - 1]} />}
            {warning && (
              <span className="transport-note booking-warning">
                <Ticket size={16} aria-hidden="true" />
                <span>
                  {warning} · Original ticket ·{" "}
                  {leg.reservedRoute ? leg.reservedRoute.from + " → " + leg.reservedRoute.to : leg.label}
                  {leg.ticket && " · " + periodLabel(leg.ticket, true)}
                </span>
              </span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
