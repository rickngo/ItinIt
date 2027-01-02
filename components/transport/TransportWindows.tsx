"use client";

import { useState } from "react";
import { hasSeat } from "@/lib/model";
import { BookingWarning } from "../ui/marks/BookingWarning";
import { EditWindow } from "../ui/windows/EditWindow";
import { PeopleField } from "../ui/fields/PeopleField";
import type { LegField } from "./inspectLegs";
import { RouteFields, TimeFields } from "./LegFields";
import { ModeField, serviceLabels, useModeDialog } from "./ModeFields";
import { Nights } from "./Nights";
import { type TransportWindowProps, useLegDraft } from "./useLegDraft";
import { firstOf } from "@/lib/sure";

const timeFields: LegField[] = [
  "date",
  "arrivalDate",
  "time",
  "arrivalTime",
  "duration",
  "zone",
  "arrivalZone",
];
const routeFields: LegField[] = ["from", "to", "zone", "arrivalZone"];
export const windowFor = (field?: LegField) =>
  field === "from" || field === "to" ? "route" : field === "passengers" ? "travelers" : "when";

export function WhenWindow(props: TransportWindowProps) {
  const draft = useLegDraft(props);
  return (
    <EditWindow
      label="Day and time"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep(...timeFields)}
    >
      <TimeFields draft={draft} />
      <Nights {...draft} changed={draft.dirty} />
    </EditWindow>
  );
}

export function RouteWindow(props: TransportWindowProps) {
  const draft = useLegDraft(props);
  return (
    <EditWindow
      label="From and to"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep(...routeFields)}
    >
      <RouteFields draft={draft} />
    </EditWindow>
  );
}

export function KindWindow(props: TransportWindowProps) {
  const draft = useLegDraft(props);
  const modes = useModeDialog(draft);
  const { leg, change } = draft;
  const type = leg.mode.type ?? "";
  const [before] = useState(leg);
  const places = (type === "Flight") !== (before.mode.type === "Flight");
  return (
    <>
      <EditWindow
        label="Kind of transport"
        dirty={draft.dirty}
        close={props.close}
        keep={() => draft.keep(...(places ? routeFields : []))}
      >
        <ModeField draft={draft} manage={modes.manage} />
        {places && <RouteFields draft={draft} />}
        {type !== "Walking" && (
          <div className="fields">
            <label>
              {serviceLabels[type] || "Service"}
              <input
                placeholder="Optional"
                value={leg.service}
                onChange={(e) => change((now) => ({ ...now, service: e.target.value }))}
              />
            </label>
            {hasSeat(type) && (
              <label>
                Seat
                <input
                  placeholder="Optional"
                  value={leg.seat}
                  onChange={(e) => change((now) => ({ ...now, seat: e.target.value }))}
                />
              </label>
            )}
          </div>
        )}
      </EditWindow>
      {modes.dialog}
    </>
  );
}

export function BookingWindow(props: TransportWindowProps) {
  const [before] = useState(() => firstOf(props.legs));
  const adding = !before.booked && !props.unsaved;
  const legs = adding ? props.legs.map((l) => ({ ...l, booked: true })) : props.legs;
  const draft = useLegDraft({ ...props, legs });
  const { leg, change } = draft;
  return (
    <EditWindow
      label="Booking"
      dirty={draft.dirty}
      prefilled={adding}
      close={props.close}
      keep={() => draft.keep()}
    >
      <label className="check">
        <input
          type="checkbox"
          checked={leg.booked}
          onChange={(e) => change((now) => ({ ...now, booked: e.target.checked }))}
        />
        Booked
      </label>
      <label>
        Confirmation number
        <input
          placeholder="Optional"
          value={leg.booked ? leg.reference : ""}
          onChange={(e) => change((now) => ({ ...now, booked: true, reference: e.target.value }))}
        />
      </label>
      {props.placed && before.booked && !leg.booked && <BookingWarning reference={before.reference} />}
    </EditWindow>
  );
}

export function TravelersWindow(props: TransportWindowProps) {
  const draft = useLegDraft(props);
  return (
    <EditWindow
      label="Traveling"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep("passengers")}
    >
      <PeopleField
        trip={draft.trip}
        ids={draft.check.plan.travelerIds}
        field="passengers"
        onChange={(ids) => draft.changeAll({ passengers: ids ?? null })}
      />
      <Nights {...draft} changed={draft.dirty} />
    </EditWindow>
  );
}

export function NotesWindow(props: TransportWindowProps) {
  const draft = useLegDraft(props);
  return (
    <EditWindow label="Notes" dirty={draft.dirty} close={props.close} keep={() => draft.keep()}>
      <label>
        Notes
        <textarea
          rows={3}
          placeholder="Optional"
          value={draft.leg.notes}
          onChange={(e) => {
            const notes = e.target.value;
            draft.change((now) => ({ ...now, notes }));
          }}
        />
      </label>
    </EditWindow>
  );
}
