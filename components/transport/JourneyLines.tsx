"use client";

import type { ReactNode } from "react";
import {
  BadgeCheck,
  Clock3,
  ClockFading,
  MapPin,
  Plus,
  Route as RouteIcon,
  StickyNote,
  Users,
} from "lucide-react";
import {
  differentTicketTime,
  elapsedTime,
  endpointLabel,
  formatDate,
  formatTime,
  localEndpoint,
  type Route,
  samePeople,
  timeMinutes,
  transportLeg,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { isTimeZone, zoneName } from "@/lib/timeZones";
import { rangeLabel } from "../agenda/agendaLayout";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/BookingMark";
import {
  BackLine,
  DetailAction,
  DetailLine,
  ListHeading,
  type OpenWindow,
  RemoveLine,
} from "../ui/DetailLine";
import { Directions } from "../ui/Directions";
import { ItemIcon } from "../ui/ItemIcon";
import { inspectLegs, type LegCheck } from "./inspectLegs";
import { journeyName, type LegDraft, routeName } from "./journeyDraft";
import {
  BookingWindow,
  ConnectionWindow,
  hasSeat,
  KindWindow,
  NotesWindow,
  RouteWindow,
  TravelersWindow,
  WhenWindow,
  windowFor,
} from "./JourneyWindows";
import { journeyOf, type JourneyWindowName, type JourneyWindowProps } from "./useLegDraft";

export type JourneyLinesProps = {
  trip: Trip;
  legs: LegDraft[];
  /** The one of several parts that is looked at. */
  part?: string;
  person?: string;
  /** Whether it is on the itinerary already. */
  placed: boolean;
  /** Where a new flight starts or ends. */
  home?: Route;
  window: OpenWindow<JourneyWindowName>;
  /** Values for the open window that were never saved, and the plan they were entered on. */
  unsaved?: { legs: LegDraft[]; base: Trip };
  /** What the open window has to correct. */
  wrong?: LegCheck;
  disabled: boolean;
  save: JourneyWindowProps["save"];
  saveMode: JourneyWindowProps["saveMode"];
  openPart: (id?: string) => void;
  /** Takes away one part, or all of it. */
  remove?: () => void;
  removePart: (id: string) => void;
};

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

/** The hours between two clocks, each in its own time zone. */
function hours(start: LegDraft["start"], end: LegDraft["end"]) {
  return start.date === end.date && start.zone === end.zone && start.time < end.time
    ? rangeLabel(timeMinutes(start.time), timeMinutes(end.time))
    : formatTime(start.time) + "–" + formatTime(end.time);
}
/** The same, naming the time zones when they differ. */
function localHours(start: LegDraft["start"], end: LegDraft["end"]) {
  if (start.zone === end.zone || !isTimeZone(start.zone) || !isTimeZone(end.zone)) return hours(start, end);
  const at = ({ time, zone }: LegDraft["start"]) => formatTime(time) + " " + zoneName(zone);
  return at(start) + " – " + at(end);
}
const days = (start: string, end: string) => longDate(start) + (end === start ? "" : " – " + longDate(end));
const isWalk = (l: LegDraft) => l.mode.subcategory === "Walking";

/** The part with the arrival of a walk, which follows from how long it takes. */
function clocks(l: LegDraft, { time }: LegCheck) {
  return { start: l.start, end: isWalk(l) && time ? localEndpoint(time.end) : l.end };
}

/** Every detail of a journey, a line each. Several parts are a list, and each opens in the same panel. */
export function JourneyLines(props: JourneyLinesProps) {
  const { trip, legs, person, placed, window, unsaved, disabled, openPart } = props;
  const checks = inspectLegs(trip, legs, person);
  const several = legs.length > 1;
  const one = several ? legs.find((l) => l.id === props.part) : legs[0]!;
  const form: JourneyWindowProps = {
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
        <ListHeading
          words="Parts"
          add={{
            label: "Add connection",
            expanded: window.name === "connection",
            disabled,
            onClick: () => window.open("connection"),
          }}
        >
          {connection}
        </ListHeading>
        <PartList legs={legs} checks={checks} open={openPart} />
        <TravelersLine {...props} form={form} checks={checks} />
        {props.remove && (
          <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
        )}
      </div>
    );
  const check = checks.find((c) => c.plan.id === one.id)!;
  const lines = { ...props, form, one, check };
  return (
    <div className="detail-lines">
      {several && (
        <BackLine
          label="Part of"
          icon={<RouteIcon size={16} />}
          title={journeyName(legs)}
          text={legs.length + " parts"}
          open={() => openPart()}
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
      <DetailLine
        label="Notes"
        icon={<StickyNote size={16} />}
        text={one.notes.trim()}
        expanded={window.name === "notes"}
        disabled={disabled}
        onOpen={() => window.open("notes")}
      >
        {window.name === "notes" && <NotesWindow {...form} leg={one.id} />}
      </DetailLine>
      {several ? (
        <RemoveLine words="Remove this part" disabled={disabled} remove={() => props.removePart(one.id)} />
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

/** When the whole journey starts and ends. Its parts decide that, so it isn't a field. */
function Total({ legs, checks }: { legs: LegDraft[]; checks: LegCheck[] }) {
  const { start } = legs[0]!;
  const last = checks.at(-1)!;
  const { end } = clocks(legs.at(-1)!, last);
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
              elapsedTime(checks[0]!.time!.start, last.time!.end) +
              " in total"
            : timed
              ? "Times pending"
              : "Anytime"}
        </span>
      </p>
    </div>
  );
}

function PartList({
  legs,
  checks,
  open,
}: {
  legs: LegDraft[];
  checks: LegCheck[];
  open: (id: string) => void;
}) {
  return (
    <ul className="detail-list" aria-label="Parts">
      {legs.map((l, i) => {
        const { time, connection } = checks[i]!;
        const { start, end } = clocks(l, checks[i]!);
        const flights = [legs[i - 1], l].every((leg) => leg?.mode.subcategory === "Flight");
        return (
          <li key={l.id}>
            {connection && (
              <small className="detail-between">
                {connection + (flights ? " between flights" : " between parts") + " in " + l.from}
              </small>
            )}
            <button type="button" className="detail-entry" onClick={() => open(l.id)}>
              <ItemIcon kind="transport" subcategory={l.mode.subcategory} size={16} />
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

type LineProps = JourneyLinesProps & { form: JourneyWindowProps; one: LegDraft; check: LegCheck };

/** How a line opens its window. */
const opens = ({ window, disabled }: JourneyLinesProps, name: JourneyWindowName) => ({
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
          <Directions
            icon
            className="icon"
            name={from + (one.mode.subcategory === "Flight" ? " airport" : "")}
          />
        )
      }
    >
      {props.window.name === "route" && <RouteWindow {...form} leg={one.id} />}
    </DetailLine>
  );
}

function KindLine({ form, one, ...props }: LineProps) {
  const type = one.mode.subcategory;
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
      {props.window.name === "kind" && <KindWindow {...form} leg={one.id} home={props.home} />}
    </DetailLine>
  );
}

/** What the ticket says when the plan has moved on from it. */
function reservation(trip: Trip, one: LegDraft, { time }: LegCheck) {
  const link = journeyOf(trip, [one])?.legs.find((l) => l.id === one.id);
  if (!link || !one.booked) return "";
  const { ticket } = transportLeg(trip, link);
  const route = link.reservedRoute;
  return [
    ticket &&
      (!time || differentTicketTime(ticket, time)) &&
      "Booked for " + endpointLabel(ticket.start) + " – " + endpointLabel(ticket.end),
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

/** Who is on this part, or on all of them. */
function TravelersLine({
  form,
  checks,
  one,
  ...props
}: JourneyLinesProps & { form: JourneyWindowProps; checks: LegCheck[]; one?: LegDraft }): ReactNode {
  const { trip, legs } = props;
  const names = useItineraryNames();
  if (trip.travelers.length < 2) return null;
  const everyone = trip.travelers.map((person) => person.id);
  const shown = one ? checks.filter((c) => c.plan.id === one.id) : checks;
  const ids = shown[0]!.plan.travelerIds;
  const varies = shown.some(({ plan }) => !samePeople(plan.travelerIds ?? everyone, ids ?? everyone));
  return (
    <DetailLine
      label="Traveling"
      icon={<Users size={16} />}
      title={
        varies ? "Varies by part" : ids ? travelerNames(trip, ids, undefined, names) || "No one" : "Everyone"
      }
      text="Traveling"
      {...opens(props, "travelers")}
    >
      {props.window.name === "travelers" && (
        <TravelersWindow {...form} leg={(one ?? legs[0]!).id} all={!one} />
      )}
    </DetailLine>
  );
}
