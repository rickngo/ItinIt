"use client";

import { BadgeCheck, Clock3, ClockFading, MapPin, Plus } from "lucide-react";
import { type TravelerId, elapsedTime, hasSeat, type Trip } from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";
import { DetailLine } from "../ui/windows/DetailLine";
import { DetailAction, RemoveLine } from "../ui/windows/DetailAction";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import { NotesLine } from "../ui/windows/NotesLine";
import { Directions } from "../ui/marks/Directions";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { bookingMismatch } from "./bookedLegs";
import { inspectLegs, type LegCheck } from "./inspectLegs";
import { clocks, days, isWalk, localHours } from "./legTimes";
import type { LegDraft } from "./transportDraft";
import { TravelersLine } from "./TravelersLine";
import {
  BookingWindow,
  KindWindow,
  NotesWindow,
  RouteWindow,
  WhenWindow,
  windowFor,
} from "./TransportWindows";
import type { TransportWindowName, TransportWindowProps } from "./useLegDraft";
import { firstOf } from "@/lib/sure";

export type TransportLinesProps = {
  trip: Trip;
  leg: LegDraft;
  person?: TravelerId;
  placed: boolean;
  window: OpenWindow<TransportWindowName>;
  unsaved?: { legs: LegDraft[]; base: Trip };
  wrong?: LegCheck;
  disabled: boolean;
  save: TransportWindowProps["save"];
  saveMode: TransportWindowProps["saveMode"];
  addConnection: () => void;
  addBefore: () => void;
  remove?: () => void;
};

export function TransportLines(props: TransportLinesProps) {
  const { trip, leg: one, person, placed, window, unsaved, disabled } = props;
  const checks = inspectLegs(trip, [one], person);
  const form: TransportWindowProps = {
    trip: unsaved?.base ?? trip,
    legs: unsaved?.legs ?? [one],
    unsaved: !!unsaved,
    person,
    placed,
    wrong: props.wrong,
    save: props.save,
    saveMode: props.saveMode,
    close: window.close,
  };
  const lines = { ...props, form, one, check: firstOf(checks) };
  return (
    <div className="detail-lines">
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
      <TravelersLine trip={trip} window={window} disabled={disabled} form={form} checks={checks} />
      <NotesLine
        text={one.notes.trim()}
        expanded={window.name === "notes"}
        disabled={disabled}
        onOpen={() => window.open("notes")}
      >
        {window.name === "notes" && <NotesWindow {...form} />}
      </NotesLine>
      <div className="detail-actions">
        <DetailAction icon={Plus} words="Add leg before" disabled={disabled} onClick={props.addBefore} />
        <DetailAction icon={Plus} words="Add connection" disabled={disabled} onClick={props.addConnection} />
      </div>
      {props.remove && <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />}
    </div>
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
      {props.window.name === "when" && <WhenWindow {...form} />}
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
      {props.window.name === "route" && <RouteWindow {...form} />}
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
      {props.window.name === "kind" && <KindWindow {...form} />}
    </DetailLine>
  );
}

function BookingLine({ form, one, check, ...props }: LineProps) {
  const warning = bookingMismatch(props.trip, one, check);
  return (
    <DetailLine
      label="Booking"
      icon={one.booked ? <BookingMark mismatch={!!warning} /> : <BadgeCheck size={16} />}
      title={one.booked ? "Booked" : undefined}
      text={one.booked ? one.reference.trim() : undefined}
      warning={warning}
      {...opens(props, "booking")}
    >
      {props.window.name === "booking" && <BookingWindow {...form} />}
    </DetailLine>
  );
}
