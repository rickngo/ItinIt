"use client";

import type { ReactNode } from "react";
import { BadgeCheck, Clock3, ClockFading, MapPin, Plus, Route as RouteIcon, Users } from "lucide-react";
import {
  type TravelerId,
  type LegId,
  differentTicketTime,
  elapsedTime,
  periodLabel,
  formatDate,
  formatTime,
  hasSeat,
  localEndpoint,
  samePeople,
  transportLeg,
  travelerNames,
  type Trip,
  hoursLabel,
} from "@/lib/model";
import { isTimeZone, zoneName } from "@/lib/timeZones";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/marks/BookingMark";
import { BackLine, DetailLine } from "../ui/windows/DetailLine";
import { DetailAction, RemoveLine } from "../ui/windows/DetailAction";
import { LineHeading } from "../ui/windows/LineHeading";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import { NotesLine } from "../ui/windows/NotesLine";
import { Directions } from "../ui/marks/Directions";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { inspectLegs, type LegCheck } from "./inspectLegs";
import { transportName, type LegDraft, routeName } from "./transportDraft";
import {
  BookingWindow,
  ConnectionWindow,
  KindWindow,
  NotesWindow,
  RouteWindow,
  TravelersWindow,
  WhenWindow,
  windowFor,
} from "./TransportWindows";
import { transportOf, type TransportWindowName, type TransportWindowProps } from "./useLegDraft";
import { firstOf, sure, lastOf } from "@/lib/sure";

export type TransportLinesProps = {
  trip: Trip;
  legs: LegDraft[];
  legId?: LegId;
  person?: TravelerId;
  placed: boolean;
  window: OpenWindow<TransportWindowName>;
  unsaved?: { legs: LegDraft[]; base: Trip };
  wrong?: LegCheck;
  disabled: boolean;
  save: TransportWindowProps["save"];
  saveMode: TransportWindowProps["saveMode"];
  openLeg: (id?: LegId) => void;
  remove?: () => void;
  removeLeg: (id: LegId) => void;
};

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

function hours(start: LegDraft["start"], end: LegDraft["end"]) {
  return start.date === end.date && start.zone === end.zone && start.time < end.time
    ? hoursLabel(start.time, end.time)
    : formatTime(start.time) + "–" + formatTime(end.time);
}
function localHours(start: LegDraft["start"], end: LegDraft["end"]) {
  if (start.zone === end.zone || !isTimeZone(start.zone) || !isTimeZone(end.zone)) return hours(start, end);
  const at = ({ time, zone }: LegDraft["start"]) => formatTime(time) + " " + zoneName(zone);
  return at(start) + " – " + at(end);
}
const days = (start: string, end: string) => longDate(start) + (end === start ? "" : " – " + longDate(end));
const isWalk = (l: LegDraft) => l.mode.type === "Walking";

function clocks(l: LegDraft, { time }: LegCheck) {
  return { start: l.start, end: isWalk(l) && time ? localEndpoint(time.end) : l.end };
}

export function TransportLines(props: TransportLinesProps) {
  const { trip, legs, person, placed, window, unsaved, disabled, openLeg } = props;
  const checks = inspectLegs(trip, legs, person);
  const several = legs.length > 1;
  const one = several ? legs.find((l) => l.id === props.legId) : firstOf(legs);
  const form: TransportWindowProps = {
    trip: unsaved?.base ?? trip,
    legs: unsaved?.legs ?? legs,
    unsaved: !!unsaved,
    person,
    placed,
    wrong: props.wrong,
    save: props.save,
    saveMode: props.saveMode,
    close: window.close,
  };
  const connection = window.name === "connection" && <ConnectionWindow {...form} />;
  if (!one)
    return (
      <div className="detail-lines">
        <Total legs={legs} checks={checks} />
        <LineHeading
          words="Legs"
          add={{
            label: "Add connection",
            expanded: window.name === "connection",
            disabled,
            onClick: () => window.open("connection"),
          }}
        >
          {connection}
        </LineHeading>
        <LegList legs={legs} checks={checks} open={openLeg} />
        <TravelersLine {...props} form={form} checks={checks} />
        {props.remove && (
          <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
        )}
      </div>
    );
  const check = sure(checks.find((c) => c.plan.id === one.id));
  const lines = { ...props, form, one, check };
  return (
    <div className="detail-lines">
      {several && (
        <BackLine
          label="Leg of"
          icon={<RouteIcon size={16} />}
          title={transportName(legs)}
          text={legs.length + " legs"}
          open={() => openLeg()}
        />
      )}
      {placed ? (
        <>
          <WhenLine {...lines} />
          <RouteLine {...lines} />
          <KindLine {...lines} />
        </>
      ) : (
        <>
          <KindLine {...lines} />
          <RouteLine {...lines} />
          <WhenLine {...lines} />
        </>
      )}
      <BookingLine {...lines} />
      <TravelersLine {...props} form={form} checks={checks} one={one} />
      <NotesLine
        text={one.notes.trim()}
        expanded={window.name === "notes"}
        disabled={disabled}
        onOpen={() => window.open("notes")}
      >
        {window.name === "notes" && <NotesWindow {...form} leg={one.id} />}
      </NotesLine>
      {several ? (
        <RemoveLine words="Remove this leg" disabled={disabled} remove={() => props.removeLeg(one.id)} />
      ) : (
        <>
          <div className="detail-actions">
            <DetailAction
              icon={Plus}
              words="Add connection"
              disabled={disabled}
              expanded={window.name === "connection"}
              onClick={() => window.open("connection")}
            >
              {connection}
            </DetailAction>
          </div>
          {props.remove && (
            <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
          )}
        </>
      )}
    </div>
  );
}

function Total({ legs, checks }: { legs: LegDraft[]; checks: LegCheck[] }) {
  const { start } = firstOf(legs);
  const last = lastOf(checks);
  const { end } = clocks(lastOf(legs), last);
  const timed = checks.filter((c) => c.time).length;
  return (
    <div className="detail-line" data-two="true">
      <span className="detail-icon">
        <Clock3 size={16} />
      </span>
      <p className="detail-fact">
        <strong>{days(start.date, end.date)}</strong>
        <span>
          {timed === checks.length
            ? localHours(start, end) +
              " · " +
              elapsedTime(sure(firstOf(checks).time).start, sure(last.time).end) +
              " in total"
            : timed
              ? "Times pending"
              : "Anytime"}
        </span>
      </p>
    </div>
  );
}

function LegList({
  legs,
  checks,
  open,
}: {
  legs: LegDraft[];
  checks: LegCheck[];
  open: (id: LegId) => void;
}) {
  return (
    <ul className="detail-list" aria-label="Legs">
      {legs.map((l, i) => {
        const { time, connection } = sure(checks[i]);
        const { start, end } = clocks(l, sure(checks[i]));
        const flights = [legs[i - 1], l].every((leg) => leg?.mode.type === "Flight");
        return (
          <li key={l.id}>
            {connection && (
              <small className="detail-between">
                {connection + (flights ? " between flights" : " between legs") + " in " + l.from}
              </small>
            )}
            <button type="button" className="detail-item" onClick={() => open(l.id)}>
              <ItemIcon kind="transport" subcategory={l.mode.type} size={16} />
              <strong>{routeName(l) || l.mode.name}</strong>
              <span>
                {time ? hours(start, end) : "Times pending"}
                {l.booked && <small>Booked</small>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type LineProps = TransportLinesProps & { form: TransportWindowProps; one: LegDraft; check: LegCheck };

const opens = ({ window, disabled }: TransportLinesProps, name: TransportWindowName) => ({
  expanded: window.name === name,
  disabled,
  onOpen: () => window.open(name),
});

function WhenLine({ form, one, check, ...props }: LineProps) {
  const { time, error, field } = check;
  const { start, end } = clocks(one, check);
  const Icon = time ? Clock3 : ClockFading;
  return (
    <DetailLine
      label="Day and time"
      icon={<Icon size={16} />}
      title={days(start.date, end.date)}
      text={
        time
          ? localHours(start, end) + " · " + elapsedTime(time.start, time.end)
          : "Anytime" + (isWalk(one) && one.duration ? " · " + one.duration + " min" : "")
      }
      warning={error && field && windowFor(field) === "when" ? error : undefined}
      {...opens(props, "when")}
    >
      {props.window.name === "when" && <WhenWindow {...form} leg={one.id} />}
    </DetailLine>
  );
}

function RouteLine({ form, one, ...props }: LineProps) {
  const from = one.from.trim();
  const to = one.to.trim();
  return (
    <DetailLine
      label="From and to"
      icon={<MapPin size={16} />}
      title={from}
      text={to && "to " + to}
      {...opens(props, "route")}
      end={
        from && (
          <Directions icon className="icon" name={from + (one.mode.type === "Flight" ? " airport" : "")} />
        )
      }
    >
      {props.window.name === "route" && <RouteWindow {...form} leg={one.id} />}
    </DetailLine>
  );
}

function KindLine({ form, one, ...props }: LineProps) {
  const type = one.mode.type;
  return (
    <DetailLine
      label="Kind of transport"
      icon={<ItemIcon kind="transport" subcategory={type} size={16} />}
      title={one.mode.name}
      text={[
        !isWalk(one) && one.service.trim(),
        hasSeat(type) && one.seat.trim() && "Seat " + one.seat.trim(),
      ]
        .filter(Boolean)
        .join(" · ")}
      {...opens(props, "kind")}
    >
      {props.window.name === "kind" && <KindWindow {...form} leg={one.id} />}
    </DetailLine>
  );
}

function reservation(trip: Trip, one: LegDraft, { time }: LegCheck) {
  const link = transportOf(trip, [one])?.legs.find((l) => l.id === one.id);
  if (!link || !one.booked) return "";
  const { ticket } = transportLeg(trip, link);
  const route = link.reservedRoute;
  return [
    ticket && (!time || differentTicketTime(ticket, time)) && "Booked for " + periodLabel(ticket, true),
    route &&
      (route.from !== one.from || route.to !== one.to) &&
      "Reserved route · " + route.from + " → " + route.to,
  ]
    .filter(Boolean)
    .join("\n");
}

function BookingLine({ form, one, check, ...props }: LineProps) {
  const warning = reservation(props.trip, one, check);
  return (
    <DetailLine
      label="Booking"
      icon={one.booked ? <BookingMark mismatch={!!warning} /> : <BadgeCheck size={16} />}
      title={one.booked ? "Booked" : undefined}
      text={one.booked ? one.reference.trim() : undefined}
      warning={warning}
      {...opens(props, "booking")}
    >
      {props.window.name === "booking" && <BookingWindow {...form} leg={one.id} />}
    </DetailLine>
  );
}

function TravelersLine({
  form,
  checks,
  one,
  ...props
}: TransportLinesProps & { form: TransportWindowProps; checks: LegCheck[]; one?: LegDraft }): ReactNode {
  const { trip, legs } = props;
  const names = useItineraryNames();
  if (trip.travelers.length < 2) return null;
  const everyone = trip.travelers.map((person) => person.id);
  const shown = one ? checks.filter((c) => c.plan.id === one.id) : checks;
  const ids = firstOf(shown).plan.travelerIds;
  const varies = shown.some(({ plan }) => !samePeople(plan.travelerIds ?? everyone, ids ?? everyone));
  return (
    <DetailLine
      label="Traveling"
      icon={<Users size={16} />}
      title={
        varies ? "Varies by leg" : ids ? travelerNames(trip, ids, undefined, names) || "No one" : "Everyone"
      }
      text="Traveling"
      {...opens(props, "travelers")}
    >
      {props.window.name === "travelers" && (
        <TravelersWindow {...form} leg={(one ?? firstOf(legs)).id} all={!one} />
      )}
    </DetailLine>
  );
}
