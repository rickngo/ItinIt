import { useState } from "react";
import { journeysFor, type SavedActivity, type Trip } from "@/lib/model";
import { FieldProblem } from "../ui/EntryWindow";
import { inspectLegs, type LegCheck, type LegField } from "./inspectLegs";
import { type LegDraft, routeName } from "./journeyDraft";
import { findZones } from "./useAirportZones";

export type JourneyWindowName = "when" | "route" | "kind" | "booking" | "travelers" | "notes" | "connection";

export type JourneyWindowProps = {
  trip: Trip;
  legs: LegDraft[];
  /** Whose panel this is. A new part is for the group that they are with. */
  person?: string;
  /** Whether it is on the itinerary, where every change has to be complete. */
  placed: boolean;
  /** Holds values that were never saved, from a save that failed or a drop on the calendar. */
  unsaved?: boolean;
  /** What stands in the way of adding it, for the window that can change it. */
  wrong?: LegCheck;
  save: (legs: LegDraft[], base: Trip) => Promise<void> | void;
  saveMode: (mode: SavedActivity, remove: boolean, base: Trip) => Promise<Trip>;
  close: () => void;
};

/** The journey that these parts belong to, as it was saved. */
export const journeyOf = (trip: Trip, legs: { id: string }[]) =>
  journeysFor(trip).find((journey) => journey.legs.some((l) => legs.some((leg) => leg.id === l.id)));

/** What one window changes about a journey. Whatever arrives meanwhile, it keeps the plan it opened on. */
export function useLegDraft(props: JourneyWindowProps, id: string, added?: LegDraft) {
  const { person, placed } = props;
  const [trip, setTrip] = useState(props.trip);
  const [original] = useState(props.legs);
  const [legs, setLegs] = useState(added ? [...props.legs, added] : props.legs);
  const [dirty, setDirty] = useState(!!props.unsaved);
  const leg = legs.find((l) => l.id === id)!;
  const checks = inspectLegs(trip, legs, person);
  const change = (update: (leg: LegDraft) => LegDraft) => {
    setDirty(true);
    setLegs((all) => all.map((l) => (l.id === id ? update(l) : l)));
  };

  /** What this window has to correct before it can close. */
  function check(next: LegDraft[], fields: LegField[]) {
    const before = inspectLegs(trip, original, person);
    for (const { error, field, plan, time, index } of inspectLegs(trip, next, person)) {
      if (!error) continue;
      const l = next[index]!;
      const missing = (field === "from" || field === "to") && !l[field].trim();
      if (l.id === id && field && fields.includes(field)) {
        if (placed || !missing) throw new FieldProblem(field, error);
      }
      // Something new can wait until it is added. So can what was wrong already, unless its time would be lost.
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
    check: checks.find((c) => c.plan.id === id)!,
    dirty,
    change,
    /** Changes every part. */
    changeAll: (patch: Partial<LegDraft>) => {
      setDirty(true);
      setLegs((all) => all.map((l) => ({ ...l, ...patch })));
    },
    /** Saves a way of traveling for the whole trip, and uses it here. */
    async saveMode(mode: SavedActivity, remove: boolean, instead: SavedActivity) {
      setTrip(await props.saveMode(mode, remove, trip));
      setDirty(true);
      setLegs((all) => all.map((l) => (l.id === id || l.mode.id === mode.id ? { ...l, mode: instead } : l)));
    },
    async keep(...fields: LegField[]) {
      const next = await Promise.all(legs.map(findZones));
      setLegs(next);
      check(next, fields);
      await props.save(next, trip);
    },
  };
}
export type LegDraftState = ReturnType<typeof useLegDraft>;
