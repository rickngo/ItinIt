"use client";

import { useState } from "react";
import type { Route, SavedActivity } from "@/lib/model";
import { BookingWarning } from "../ui/BookingWarning";
import { EntryWindow } from "../ui/EntryWindow";
import { PeopleField } from "../ui/PeopleField";
import { changeMode } from "./changeMode";
import type { LegField } from "./inspectLegs";
import { type LegDraft, modeChoices, nextLeg } from "./journeyDraft";
import { RouteFields, TimeFields } from "./LegFields";
import ModeDialog from "./ModeDialog";
import { nightChanges } from "./nightChanges";
import { journeyOf, type JourneyWindowProps, type LegDraftState, useLegDraft } from "./useLegDraft";

type PartWindowProps = JourneyWindowProps & { leg: string };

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
/** The window that can put a field right. */
export const windowFor = (field?: LegField) =>
  field === "from" || field === "to" ? "route" : field === "passengers" ? "travelers" : "when";

/** What a change does to the nights around it. */
function Nights({ draft }: { draft: LegDraftState }) {
  const { trip, legs, checks, dirty } = draft;
  const plans = checks.map((c) => c.plan);
  const known = dirty && checks.every((c) => !c.error || c.field === "from" || c.field === "to");
  return (
    <small className="booking-warning" role="status">
      {known &&
        nightChanges(trip, journeyOf(trip, legs), plans).map((text) => <span key={text}>{text}</span>)}
    </small>
  );
}

export function WhenWindow({ leg, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, leg);
  return (
    <EntryWindow
      label="Day and time"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep(...timeFields)}
    >
      <TimeFields draft={draft} />
      <Nights draft={draft} />
    </EntryWindow>
  );
}

export function RouteWindow({ leg, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, leg);
  return (
    <EntryWindow
      label="From and to"
      dirty={draft.dirty}
      wrong={props.wrong}
      close={props.close}
      keep={() => draft.keep(...routeFields)}
    >
      <RouteFields draft={draft} />
    </EntryWindow>
  );
}

const serviceLabels: Record<string, string> = {
  Train: "Train number",
  Flight: "Flight number",
  Bus: "Bus number",
  Ferry: "Ferry operator",
  Taxi: "Taxi company",
  Car: "Rental company",
  Cycling: "Bike rental",
};
export const hasSeat = (type?: string) => ["Train", "Bus", "Flight", "Ferry"].includes(type ?? "");

/** Which way of traveling, with those made for this trip. */
function ModeField({
  draft,
  home,
  manage,
}: {
  draft: LegDraftState;
  home?: Route;
  manage: (mode?: SavedActivity) => void;
}) {
  const { leg, trip, check, change } = draft;
  // A mode that isn't saved yet gets a new ID each time, so keep the list for as long as the trip.
  const [known, setKnown] = useState({ trip, choices: modeChoices(trip) });
  if (known.trip !== trip) setKnown({ trip, choices: modeChoices(trip) });
  const all = (list: SavedActivity[]) =>
    list.map((m) => (m.name === leg.mode.name && m.subcategory === leg.mode.subcategory ? leg.mode : m));
  const presets = all(known.choices.presets);
  const custom = all(known.choices.custom);
  if (![...presets, ...custom].some((m) => m.id === leg.mode.id)) custom.push(leg.mode);
  const options = (list: SavedActivity[]) =>
    list.map((m) => (
      <option key={m.id} value={m.id}>
        {m.name}
      </option>
    ));
  const own = custom.some((m) => m.id === leg.mode.id);
  return (
    <>
      <label>
        Mode
        <select
          value={leg.mode.id}
          onChange={(e) => {
            const mode = [...presets, ...custom].find((m) => m.id === e.target.value);
            if (!mode) return manage();
            change((now) => changeMode(now, mode, { trip, time: check.time, home }));
          }}
        >
          <optgroup label="Transport presets">{options(presets)}</optgroup>
          {!!custom.length && <optgroup label="Custom modes">{options(custom)}</optgroup>}
          <option value="new">New custom mode…</option>
        </select>
      </label>
      {own && (
        <div className="mode-line">
          <button type="button" className="activity-link" onClick={() => manage(leg.mode)}>
            Edit mode
          </button>
          {leg.mode.notes && <small>{leg.mode.notes}</small>}
          {leg.mode.website && /^https?:\/\//i.test(leg.mode.website) && (
            <a href={leg.mode.website} target="_blank" rel="noreferrer">
              Website
            </a>
          )}
        </div>
      )}
    </>
  );
}

/** Makes or changes a way of traveling, over the window that it was asked from. */
function useModeDialog(draft: LegDraftState) {
  const [managing, manage] = useState<{ mode?: SavedActivity }>();
  const [busy, setBusy] = useState(false);
  return {
    manage: (mode?: SavedActivity) => manage({ mode }),
    dialog: managing && (
      <ModeDialog
        mode={managing.mode}
        trip={draft.trip}
        busy={busy}
        close={() => manage(undefined)}
        save={async (mode, remove) => {
          setBusy(true);
          try {
            const train = modeChoices(draft.trip).presets.find((m) => m.name === "Train")!;
            await draft.saveMode(mode, remove, remove ? train : { ...mode, name: mode.name.trim() });
          } finally {
            setBusy(false);
          }
        }}
      />
    ),
  };
}

export function KindWindow({ leg: id, home, ...props }: PartWindowProps & { home?: Route }) {
  const draft = useLegDraft(props, id);
  const modes = useModeDialog(draft);
  const { leg, change } = draft;
  const type = leg.mode.subcategory ?? "";
  const [before] = useState(leg);
  // Airports are written as codes, so going by plane or no longer changes where it starts and ends.
  const places = (type === "Flight") !== (before.mode.subcategory === "Flight");
  return (
    <>
      <EntryWindow
        label="Kind of transport"
        dirty={draft.dirty}
        close={props.close}
        keep={() => draft.keep(...(places ? routeFields : []))}
      >
        <ModeField draft={draft} home={home} manage={modes.manage} />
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
      </EntryWindow>
      {modes.dialog}
    </>
  );
}

export function BookingWindow({ leg: id, ...props }: PartWindowProps) {
  const [before] = useState(() => props.legs.find((l) => l.id === id)!);
  // Whoever adds a booking has one, so it starts ticked.
  const adding = !before.booked && !props.unsaved;
  const legs = adding ? props.legs.map((l) => (l.id === id ? { ...l, booked: true } : l)) : props.legs;
  const draft = useLegDraft({ ...props, legs }, id);
  const { leg, change } = draft;
  return (
    <EntryWindow
      label="Booking"
      dirty={draft.dirty}
      ready={adding}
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
    </EntryWindow>
  );
}

/** Who is on one part, or on every part. */
export function TravelersWindow({ leg: id, all, ...props }: PartWindowProps & { all: boolean }) {
  const draft = useLegDraft(props, id);
  return (
    <EntryWindow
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
    </EntryWindow>
  );
}

export function NotesWindow({ leg: id, ...props }: PartWindowProps) {
  const draft = useLegDraft(props, id);
  return (
    <EntryWindow label="Notes" dirty={draft.dirty} close={props.close} keep={() => draft.keep()}>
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
    </EntryWindow>
  );
}

/** Goes on from the last part. The rest is filled in on its own page. */
export function ConnectionWindow(props: JourneyWindowProps) {
  // One that was never saved comes back as the last part.
  const [added] = useState<LegDraft>(() => {
    const last = props.legs.at(-1)!;
    return props.unsaved ? last : nextLeg(last);
  });
  const legs = props.legs.filter((l) => l.id !== added.id);
  const draft = useLegDraft({ ...props, legs }, added.id, added);
  const modes = useModeDialog(draft);
  return (
    <>
      <EntryWindow
        label="Add connection"
        dirty={draft.dirty}
        close={props.close}
        keep={() => draft.keep(...routeFields, "date")}
      >
        <ModeField draft={draft} manage={modes.manage} />
        <RouteFields draft={draft} />
      </EntryWindow>
      {modes.dialog}
    </>
  );
}
