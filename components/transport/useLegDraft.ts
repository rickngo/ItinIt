import { useRef, useState } from "react";
import { type LegId, type TravelerId, type Mode, type SavedMode, type Trip } from "@/lib/model";
import { FieldProblem } from "../ui/windows/EditWindow";
import { inspectLegs, type LegCheck, type LegField } from "./inspectLegs";
import { type LegDraft, routeName } from "./transportDraft";
import { findZones, withZones } from "./useAirportZones";
import { sure } from "@/lib/sure";

export type TransportWindowName =
  "when" | "route" | "kind" | "booking" | "travelers" | "notes" | "connection";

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

export function useLegDraft(props: TransportWindowProps, id: LegId, added?: LegDraft) {
  const { person, placed } = props;
  const [trip, setTrip] = useState(props.trip);
  const [original] = useState(props.legs);
  const [legs, setLegs] = useState(added ? [...props.legs, added] : props.legs);
  const latest = useRef(legs);
  const [dirty, setDirty] = useState(!!props.unsaved);
  const leg = sure(legs.find((l) => l.id === id));
  const checks = inspectLegs(trip, legs, person);
  function changeEach(update: (leg: LegDraft) => LegDraft) {
    latest.current = latest.current.map(update);
    setLegs(latest.current);
    return latest.current;
  }
  const change = (update: (leg: LegDraft) => LegDraft) => {
    setDirty(true);
    changeEach((l) => (l.id === id ? update(l) : l));
  };

  function check(next: LegDraft[], fields: LegField[]) {
    const before = inspectLegs(trip, original, person);
    for (const { error, field, plan, time, index } of inspectLegs(trip, next, person)) {
      if (!error) continue;
      const l = sure(next[index]);
      const missing = (field === "from" || field === "to") && !l[field].trim();
      if (l.id === id && field && fields.includes(field)) {
        if (placed || !missing) throw new FieldProblem(field, error);
      }
      const old = before.some((c) => c.plan.id === plan.id && c.error === error);
      if (placed && (missing || !(old && (time || !l.start.time))))
        throw new FieldProblem(undefined, (next.length > 1 ? routeName(l) + " · " : "") + error);
    }
  }
  return {
    trip,
    leg,
    legs,
    checks,
    check: sure(checks.find((c) => c.plan.id === id)),
    dirty,
    change,
    recognize: change,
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
      check(next, fields);
      await props.save(next, trip);
    },
  };
}
export type LegDraftState = ReturnType<typeof useLegDraft>;
export type LegEditing = Pick<LegDraftState, "trip" | "leg" | "check" | "change" | "recognize">;
