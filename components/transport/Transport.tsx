import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightLeft, CalendarDays, Clock3, GripVertical, Pencil, Search, Ticket } from "lucide-react";
import {
  differentTicketTime,
  elapsedTime,
  formatDate,
  formatTime,
  instantAt,
  type Journey,
  journeysFor,
  localEndpoint,
  transportLeg,
  type Trip,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { BookingMark } from "../ui/BookingMark";
import { CollectionHeading, SidebarHeading } from "../ui/CollectionHeading";
import { startDraftDrag } from "../agenda/agendaDrag";
import { categoryColor, colorStyle, type Palette } from "../ui/CategoryColors";
import { ItemIcon } from "../ui/ItemIcon";

export function journeyRow(trip: Trip, journey: Journey) {
  const legs = journey.legs.map((l) => transportLeg(trip, l));
  const first = legs[0]!,
    last = legs.at(-1)!;
  const title = first.route && last.route ? first.route.from + " → " + last.route.to : first.label;
  const modes = [
    ...new Set(legs.map((l) => (l.route ? l.mode.name : l.mode.subcategory || l.mode.name))),
  ].join(" + ");
  const bookings = legs.filter((l) => l.booking).length;
  const warning = bookingWarning(legs);
  // A personal view can skip a middle leg. Never turn that absence into a layover.
  const original = trip.journeys.find((j) => j.id === journey.id)?.legs ?? journey.legs;
  const adjacent = legs
    .slice(1)
    .map((leg, i) => original[original.findIndex((l) => l.id === leg.id) - 1]?.id === legs[i]!.id);
  const status =
    bookings === legs.length ? "Booked" : bookings ? bookings + " of " + legs.length + " booked" : "Planned";
  const timed = legs.every((l) => l.departure);
  const start = first.departure && localEndpoint(first.departure);
  const end = last.arrival && localEndpoint(last.arrival);
  const different = start && end && start.zone !== end.zone;
  const dates = [
    formatDate(first.date),
    start && formatTime(start.time) + (different ? " · " + zoneName(start.zone) : ""),
    end &&
      (end.date !== first.date ? formatDate(end.date) + " · " : "") +
        formatTime(end.time) +
        (different ? " · " + zoneName(end.zone) : ""),
  ];
  const elapsed = timed && adjacent.every(Boolean) ? elapsedTime(first.departure!, last.arrival!) : undefined;
  const remaining = timed ? "Separate parts" : legs.every((l) => l.pending) ? "Anytime" : "Times pending";
  const schedule = [
    start && end
      ? dates[0] + " · " + dates[1] + " → " + dates[2]
      : [dates[0], start && "Depart " + dates[1], end && "Arrive " + dates[2]].filter(Boolean).join(" · "),
    elapsed ?? remaining,
    legs.length > 1 && legs.length + " parts",
  ]
    .filter(Boolean)
    .join(" · ");
  // One line for the Library, in each place's own time.
  const when = [
    formatDate(first.date),
    start && (timed && end ? formatTime(start.time) + " → " + formatTime(end.time) : formatTime(start.time)),
    !timed && "Set time",
    status !== "Planned" && status,
  ]
    .filter(Boolean)
    .join(" · ");
  const search = legs
    .map((l) =>
      [
        l.label,
        l.route?.from,
        l.route?.to,
        l.mode.name,
        l.mode.subcategory,
        l.service,
        l.booking?.reference,
      ].join(" "),
    )
    .join(" ");
  const order = first.departure?.instant ?? instantAt(first.date, "23:59", first.pending!.departureZone);
  return {
    journey,
    first,
    adjacent,
    elapsed,
    remaining,
    title,
    modes,
    schedule,
    when,
    status,
    warning,
    search,
    timed,
    legs,
    order: Date.parse(order),
  };
}

function journeyZones(rows: Row[]) {
  return new Set(
    rows.flatMap(({ legs }) =>
      legs.flatMap((l) => [
        l.departure?.zone ?? l.pending?.departureZone,
        l.arrival?.zone ?? l.pending?.arrivalZone,
      ]),
    ),
  );
}

function JourneySummary({ rows }: { rows: Row[] }) {
  const booked = rows.filter((row) => row.status === "Booked").length;
  const planned = rows.filter((row) => row.status === "Planned").length;
  const partial = rows.length - booked - planned;
  const zones = journeyZones(rows);
  return (
    <div className="departure-summary">
      <span>
        {[booked + " booked", planned + " planned", partial && partial + " partly booked"]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span>
        <Clock3 size={16} aria-hidden="true" />
        {zones.size === 1 ? zoneName([...zones][0]!) : "Local times"}
      </span>
    </div>
  );
}

export default function Transport({
  trip,
  person,
  profiles,
  typePicker,
  full,
  drawer,
  disabled,
  selected,
  onExpand,
  onOpen,
  searches,
  colors,
}: {
  trip: Trip;
  person: string;
  colors: Palette;
  profiles: ReactNode;
  typePicker?: ReactNode;
  full: boolean;
  drawer: boolean;
  disabled: boolean;
  selected?: string;
  onExpand: () => void;
  onOpen: (journey?: Journey) => void;
  searches: Map<string, string>;
}) {
  const [query, search] = useState(searches.get(trip.id) ?? "");
  const rows = useMemo(
    () =>
      journeysFor(trip, person)
        .map((j) => journeyRow(trip, j))
        .sort((a, b) => a.order - b.order),
    [trip, person],
  );
  const visible = rows.filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()));
  const heading = {
    title: "Transport",
    action: "Add transport",
    disabled,
    onCreate: () => onOpen(),
  };
  const field = (
    <label className="search-input">
      <Search size={16} aria-hidden="true" />
      <input
        aria-label="Search transport"
        placeholder={full ? "Search routes or modes" : "Search transport"}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          searches.set(trip.id, e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !query) return;
          e.preventDefault();
          search("");
          searches.set(trip.id, "");
        }}
      />
    </label>
  );
  return (
    <section
      className={"ideas journeys" + (full ? " full" : "")}
      style={colorStyle(categoryColor("transport", colors))}
    >
      {full ? (
        <>
          <CollectionHeading {...heading}>{profiles}</CollectionHeading>
          <div className="list-tools">{field}</div>
          {!!visible.length && <JourneySummary rows={visible} />}
        </>
      ) : (
        <>
          <SidebarHeading
            {...heading}
            drawer={drawer}
            onExpand={onExpand}
            search={field}
            typePicker={typePicker}
            onDragStart={(event) => startDraftDrag(event, "transport")}
          />
        </>
      )}
      {!visible.length && (
        <p className="shelf-caption">{query ? "No matching transport." : "No transport yet"}</p>
      )}
      <JourneyList rows={visible} full={full} selected={selected} disabled={disabled} onOpen={onOpen} />
    </section>
  );
}

type Row = ReturnType<typeof journeyRow>;
type Leg = ReturnType<typeof transportLeg>;

function ticketChanged(leg: Leg) {
  return !!(
    leg.booking &&
    leg.ticket &&
    (!leg.departure ||
      !leg.arrival ||
      differentTicketTime(leg.ticket, { start: leg.departure, end: leg.arrival }))
  );
}

function routeChanged(leg: Leg) {
  return (
    leg.booking &&
    leg.reservedRoute &&
    (leg.reservedRoute.from !== leg.route?.from || leg.reservedRoute.to !== leg.route?.to)
  );
}

function bookingWarning(legs: Leg[]) {
  const time = legs.some(ticketChanged);
  const route = legs.some(routeChanged);
  if (time && route) return "Check booking times and route";
  return time ? "Check booking times" : route ? "Check booked route" : "";
}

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
  const to = previous.route?.to ?? previous.label;
  const from = next.route?.from ?? next.label;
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

function Departure({ row, zones }: { row: Row; zones: boolean }) {
  const { first, legs, title, modes, timed, status, elapsed, remaining, adjacent } = row;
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
        place={first.route?.from || first.mode.address || "Departure"}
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
        place={last.route?.to || last.mode.name.split(/ to /i)[1] || "Arrival"}
      />
      <span className="journey-status" data-state={warn ? "warning" : booked ? "booked" : "planned"}>
        {booked || warn ? <BookingMark mismatch={!!warn} /> : <CalendarDays size={16} aria-hidden="true" />}
        {status}
      </span>
      <span className="journey-action">
        {timed ? <Pencil size={14} aria-hidden="true" /> : <Clock3 size={16} aria-hidden="true" />}
        {timed ? "Edit" : "Set time"}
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

export function JourneyList({
  rows,
  full,
  selected,
  disabled,
  onOpen,
}: {
  rows: Row[];
  full?: boolean;
  selected?: string;
  disabled: boolean;
  onOpen: (journey: Journey) => void;
}) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const zones = full && journeyZones(rows).size > 1;
  return (
    <ol aria-label="Transport" className={full ? "leg-list" : "idea-list view-list"}>
      {rows.map((row, index) => {
        const { journey, first, title, modes, schedule, warning, timed } = row;
        const active = selected === journey.id;
        const drag = !full && !disabled && !timed;
        const heading = full && first.date !== rows[index - 1]?.first.date;
        return (
          <li key={journey.id} className={full ? undefined : "interest-row"}>
            {heading && (
              <h3 className="departure-day">
                <time dateTime={first.date}>
                  {formatDate(first.date, { weekday: "short", month: "short", day: "numeric" })}
                </time>
              </h3>
            )}
            <button
              className={full ? undefined : "idea-card"}
              disabled={disabled}
              data-journey={journey.id}
              aria-pressed={active}
              aria-description={schedule}
              ref={active ? current : undefined}
              onClick={() => onOpen(journey)}
              draggable={drag}
              data-hint={drag ? "Drag to a time" : undefined}
              onDragStart={(event) => {
                startDraftDrag(event, "transport");
                event.dataTransfer.setData("application/x-itinit-journey", journey.id);
              }}
            >
              {full ? (
                <Departure row={row} zones={!!zones} />
              ) : (
                <>
                  {drag && <GripVertical className="library-grip" size={14} aria-hidden="true" />}
                  <span className="category-icon library-swatch" role="img" aria-label={modes}>
                    <ItemIcon kind="transport" subcategory={first.mode.subcategory} size={16} />
                  </span>
                  <span className="library-name">
                    <strong>{title}</strong>
                    <small className="compact-meta">{row.when}</small>
                    {warning && <small className="booking-warning">{warning}</small>}
                  </span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
