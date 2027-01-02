"use client";

import { useState } from "react";
import { hasSeat, type LegId, type Mode, type SavedMode } from "@/lib/model";
import { isWebsite } from "@/lib/website";
import { BookingWarning } from "../ui/marks/BookingWarning";
import { EditWindow } from "../ui/windows/EditWindow";
import { PeopleField } from "../ui/fields/PeopleField";
import { changeMode } from "./changeMode";
import type { LegField } from "./inspectLegs";
import { type LegDraft, modeChoices, modeKey, nextLeg, train } from "./transportDraft";
import { RouteFields, TimeFields } from "./LegFields";
import ModeDialog from "./ModeDialog";
import { nightChanges } from "./nightChanges";
import { transportOf, type TransportWindowProps, type LegDraftState, useLegDraft } from "./useLegDraft";
import { sure, lastOf } from "@/lib/sure";

type PartWindowProps = TransportWindowProps & { leg: LegId };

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

function Nights({ draft }: { draft: LegDraftState }) {
  const { trip, legs, checks, dirty } = draft;
  const plans = checks.map((c) => c.plan);
  const known = dirty && checks.every((c) => !c.error || c.field === "from" || c.field === "to");
  return (
    <small className="booking-warning" role="status">
      {known &&
        nightChanges(trip, transportOf(trip, legs), plans).map((text) => <span key={text}>{text}</span>)}
    </small>
  );
}

export function WhenWindow({ leg, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, leg);
  return (
    <EditWindow
      label="Day and time"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep(...timeFields)}
    >
      <TimeFields draft={draft} />
      <Nights draft={draft} />
    </EditWindow>
  );
}

export function RouteWindow({ leg, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, leg);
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

export const serviceLabels: Record<string, string> = {
  Train: "Train number",
  Flight: "Flight number",
  Bus: "Bus number",
  Ferry: "Ferry operator",
  Taxi: "Taxi company",
  Car: "Rental company",
  Cycling: "Bike rental",
};

function ModeField({ draft, manage }: { draft: LegDraftState; manage: (mode?: SavedMode) => void }) {
  const { leg, trip, check, change } = draft;
  const { presets, custom } = modeChoices(trip);
  const options = (list: Mode[]) =>
    list.map((m) => (
      <option key={modeKey(m)} value={modeKey(m)}>
        {m.name}
      </option>
    ));
  const own = trip.modes.find((m) => m.id === leg.mode.id);
  return (
    <>
      <label>
        Mode
        <select
          value={modeKey(leg.mode)}
          onChange={(e) => {
            const mode = [...presets, ...custom].find((m) => modeKey(m) === e.target.value);
            if (!mode) return manage();
            change((now) => changeMode(now, mode, { trip, time: check.time }));
          }}
        >
          <optgroup label="Transport presets">{options(presets)}</optgroup>
          {!!custom.length && <optgroup label="Custom modes">{options(custom)}</optgroup>}
          <option value="new">New custom mode…</option>
        </select>
      </label>
      {own && (
        <div className="mode-line">
          <button type="button" className="activity-link" onClick={() => manage(own)}>
            Edit mode
          </button>
          {leg.mode.notes && <small>{leg.mode.notes}</small>}
          {isWebsite(leg.mode.website) && (
            <a href={leg.mode.website} target="_blank" rel="noreferrer">
              Website
            </a>
          )}
        </div>
      )}
    </>
  );
}

function useModeDialog(draft: LegDraftState) {
  const [managing, manage] = useState<{ mode?: SavedMode }>();
  return {
    manage: (mode?: SavedMode) => manage({ mode }),
    dialog: managing && (
      <ModeDialog
        mode={managing.mode}
        trip={draft.trip}
        close={() => manage(undefined)}
        save={async (mode, remove) => {
          await draft.saveMode(mode, remove, remove ? train : { ...mode, name: mode.name.trim() });
        }}
      />
    ),
  };
}

export function KindWindow({ leg: id, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, id);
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

export function BookingWindow({ leg: id, ...props }: PartWindowProps) {
  const [before] = useState(() => sure(props.legs.find((l) => l.id === id)));
  const adding = !before.booked && !props.unsaved;
  const legs = adding ? props.legs.map((l) => (l.id === id ? { ...l, booked: true } : l)) : props.legs;
  const draft = useLegDraft({ ...props, legs }, id);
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

export function TravelersWindow({ leg: id, all, ...props }: PartWindowProps & { all: boolean }) {
  const draft = useLegDraft(props, id);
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
        onChange={(ids) => {
          const passengers = ids ?? null;
          if (all) draft.changeAll({ passengers });
          else draft.change((now) => ({ ...now, passengers }));
        }}
      />
      <Nights draft={draft} />
    </EditWindow>
  );
}

export function NotesWindow({ leg: id, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, id);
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

export function ConnectionWindow(props: TransportWindowProps) {
  const [added] = useState<LegDraft>(() => {
    const last = lastOf(props.legs);
    return props.unsaved ? last : nextLeg(last);
  });
  const legs = props.legs.filter((l) => l.id !== added.id);
  const draft = useLegDraft({ ...props, legs }, added.id, added);
  const modes = useModeDialog(draft);
  return (
    <>
      <EditWindow
        label="Add connection"
        dirty={draft.dirty}
        close={props.close}
        keep={() => draft.keep(...routeFields, "date")}
      >
        <ModeField draft={draft} manage={modes.manage} />
        <RouteFields draft={draft} />
      </EditWindow>
      {modes.dialog}
    </>
  );
}
