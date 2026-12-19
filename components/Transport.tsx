import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GripVertical, Maximize2, Plus, Search } from "lucide-react";
import {
  differentTicketTime,
  elapsedTime,
  instantAt,
  formatDate,
  formatTime,
  journeysFor,
  localEndpoint,
  transportLeg,
  type Trip,
  type Journey,
} from "@/lib/model";
import { startDraftDrag } from "./agendaDrag";
import { itemIcon } from "./itemIcons";
import "./transport.css";

function journeyRow(trip: Trip, journey: Journey) {
  const legs = journey.legs.map((l) => transportLeg(trip, l));
  const first = legs[0],
    last = legs.at(-1)!;
  const title = first.route && last.route ? first.route.from + " → " + last.route.to : first.label;
  const modes = [
    ...new Set(legs.map((l) => (l.route ? l.mode.name : l.mode.subcategory || l.mode.name))),
  ].join(" + ");
  const bookings = legs.filter((l) => l.booking).length;
  const mismatch = legs.some(l => l.booking && l.ticket && (!l.departure || !l.arrival ||
    differentTicketTime(l.ticket, { start: l.departure, end: l.arrival })));
  const status =
    bookings === legs.length ? "Booked" : bookings ? bookings + " of " + legs.length + " booked" : "Planned";
  const timed = legs.every((l) => l.departure);
  const start = first.departure && localEndpoint(first.departure);
  const end = last.arrival && localEndpoint(last.arrival);
  const different = start && end && start.zone !== end.zone;
  const dates = [
    formatDate(first.date),
    start && formatTime(start.time) + (different ? " · " + start.zone : ""),
    end &&
      (end.date !== first.date ? formatDate(end.date) + " · " : "") +
        formatTime(end.time) +
        (different ? " · " + end.zone : ""),
  ];
  const schedule = [
    start && end
      ? dates[0] + " · " + dates[1] + " → " + dates[2]
      : [dates[0], start && "Depart " + dates[1], end && "Arrive " + dates[2]].filter(Boolean).join(" · "),
    timed
      ? elapsedTime(first.departure!, last.arrival!)
      : legs.every((l) => l.pending)
        ? "Anytime"
        : "Times pending",
    legs.length > 1 && legs.length + " legs",
  ]
    .filter(Boolean)
    .join(" · ");
  const search = legs
    .map((l) => [l.label, l.mode.name, l.mode.subcategory, l.service, l.booking?.reference].join(" "))
    .join(" ");
  const order = first.departure?.instant ?? instantAt(first.date, "23:59", first.pending!.departureZone);
  return { journey, first, title, modes, schedule, status, mismatch, search, timed, legs, order: Date.parse(order) };
}

export default function Transport({
  trip,
  person,
  profiles,
  full,
  disabled,
  selected,
  onExpand,
  onOpen,
  searches,
  notice,
}: {
  trip: Trip;
  person: string;
  profiles: ReactNode;
  full: boolean;
  disabled: boolean;
  selected?: string;
  onExpand: () => void;
  onOpen: (journey?: Journey) => void;
  searches: Map<string, string>;
  notice: string;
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
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const add = (
    <button
      className={full ? "primary" : "primary sidebar-add"}
      disabled={disabled}
      draggable={!full && !disabled}
      onDragStart={(event) => startDraftDrag(event, "transport")}
      onClick={() => onOpen()}
    >
      <Plus size={15} aria-hidden="true" />
      Add transport
    </button>
  );
  const field = (
    <label className="search-input">
      <Search size={15} aria-hidden="true" />
      <input
        aria-label="Search transport"
        placeholder={full ? "Search routes or modes" : "Search transport"}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          searches.set(trip.id, e.target.value);
        }}
      />
    </label>
  );
  return (
    <section className={"ideas journeys" + (full ? " full" : "")}>
      <div className="shelf-heading">
        <h2>Transport</h2>
        {full ? (
          <>
            {add}
            {profiles}
            {field}
          </>
        ) : (
          <div className="shelf-actions">
            <button className="icon" aria-label="Expand Transport" onClick={onExpand}>
              <Maximize2 size={15} />
            </button>
            <span className="hint" aria-hidden="true">
              Expand
            </span>
          </div>
        )}
      </div>
      {full ? (
        <p className="journey-caption" role="status">
          {notice || "Departure and arrival times are local."}
        </p>
      ) : (
        <>
          {add}
          {field}
        </>
      )}
      {!visible.length && (
        <p className="shelf-caption">
          {query ? "No matching journeys." : "Add a route now. You can fill in times later."}
        </p>
      )}
      <ol aria-label="Journeys" className="leg-list">
        {visible.map(({ journey, first, title, modes, schedule, status, mismatch, timed, legs }) => {
          const Icon = itemIcon("transport", first.mode.subcategory);
          const active = selected === journey.id;
          const drag = !full && !disabled && !timed;
          return (
            <li key={journey.id}>
              <button
                disabled={disabled}
                aria-pressed={active}
                ref={active ? current : undefined}
                onClick={() => onOpen(journey)}
                draggable={drag}
                title={drag ? "Drag onto a time or open to set times" : undefined}
                onDragStart={(event) => {
                  startDraftDrag(event, "transport");
                  event.dataTransfer.setData("application/x-itinit-journey", journey.id);
                }}
              >
                {full ? (
                  <span className="leg-icon">
                    <Icon size={16} />
                  </span>
                ) : (
                  drag && <GripVertical size={14} />
                )}
                <span>
                  <strong>{title}</strong>
                  <small>{schedule}</small>
                  {full && legs.length > 1 && (
                    <small>
                      {legs
                        .map(
                          (l) =>
                            l.label +
                            (l.departure
                              ? " · " +
                                formatTime(localEndpoint(l.departure).time) +
                                " – " +
                                formatTime(localEndpoint(l.arrival!).time)
                              : " · Anytime"),
                        )
                        .join("   /   ")}
                    </small>
                  )}
                </span>
                <span className="leg-time">
                  {modes}
                  <small>{status}</small>
                  {mismatch && <small className="booking-warning">Check booking times</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
