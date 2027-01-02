import { useRef, useState } from "react";
import { type LegId, type TravelerId, type Mode, type SavedMode, type Trip } from "@/lib/model";
import { FieldProblem } from "../ui/windows/EditWindow";
import { withArrivalDay } from "./arrivalDay";
import { inspectLegs, isBlank, type LegCheck, stopsSaving, type LegField } from "./inspectLegs";
import { type LegDraft, routeName } from "./transportDraft";
import { findZones, withZones } from "./useAirportZones";
import { firstOf, sure } from "@/lib/sure";

export type TransportWindowName = "when" | "route" | "kind" | "booking" | "travelers" | "notes";

export type TransportWindowProps = {
  trip: Trip;
  legs: LegDraft[];
  person?: TravelerId;
  placed: boolean;
  unsaved?: boolean;
  wrong?: LegCheck;
  save: (legs: LegDraft[], base: Trip) => Promise<void> | void;
  saveMode: (mode: SavedMode, remove: boolean, base: Trip) => Promise<Trip>;
  close: () => void;
};

export const transportOf = (trip: Trip, legs: { id: LegId }[]) =>
  trip.transport.find((transport) => transport.legs.some((l) => legs.some((leg) => leg.id === l.id)));

export function useLegDraft(props: TransportWindowProps) {
  const { person, placed } = props;
  const [trip, setTrip] = useState(props.trip);
  const [original] = useState(props.legs);
  const [legs, setLegs] = useState(props.legs);
  const latest = useRef(legs);
  const [dirty, setDirty] = useState(!!props.unsaved);
  const leg = firstOf(legs);
  const { id } = leg;
  const checks = inspectLegs(trip, legs, person);
  function changeEach(update: (leg: LegDraft) => LegDraft) {
    latest.current = latest.current.map((l) => withArrivalDay(l, update(l)));
    setLegs(latest.current);
    return latest.current;
  }
  const recognize = (update: (leg: LegDraft) => LegDraft) => {
    changeEach((l) => (l.id === id ? update(l) : l));
  };
  const change = (update: (leg: LegDraft) => LegDraft) => {
    setDirty(true);
    recognize(update);
  };

  function refuse(next: LegDraft[], fields: LegField[]) {
    const before = inspectLegs(trip, original, person);
    for (const check of inspectLegs(trip, next, person)) {
      const { error, field, index } = check;
      if (!error) continue;
      const l = sure(next[index]);
      if (l.id === id && field && fields.includes(field)) {
        if (placed || !isBlank(l, field)) throw new FieldProblem(field, error);
      }
      if (placed && stopsSaving(check, l, before))
        throw new FieldProblem(undefined, (next.length > 1 ? routeName(l) + " · " : "") + error);
    }
  }
  return {
    trip,
    leg,
    legs,
    checks,
    check: firstOf(checks),
    dirty,
    change,
    recognize,
    changeAll: (patch: Partial<LegDraft>) => {
      setDirty(true);
      changeEach((l) => ({ ...l, ...patch }));
    },
    async saveMode(mode: SavedMode, remove: boolean, instead: Mode) {
      setTrip(await props.saveMode(mode, remove, trip));
      setDirty(true);
      changeEach((l) => (l.id === id || l.mode.id === mode.id ? { ...l, mode: instead } : l));
    },
    async keep(...fields: LegField[]) {
      await Promise.all(legs.map(findZones));
      const next = changeEach(withZones);
      refuse(next, fields);
      await props.save(next, trip);
    },
  };
}
type LegDraftState = ReturnType<typeof useLegDraft>;
export type LegEditing = Pick<LegDraftState, "trip" | "leg" | "check" | "change" | "recognize">;
export type ModeEditing = Pick<LegDraftState, "saveMode">;
