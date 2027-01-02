import { useRef, useState } from "react";
import type { LegId, Mode, SavedMode, TravelerId, Trip } from "@/lib/model";
import { firstOf, sure } from "@/lib/sure";
import { withArrivalDay } from "./arrivalDay";
import { inspectLegs } from "./inspectLegs";
import { type LegDraft, nextLeg, previousLeg } from "./transportDraft";
import type { LegEditing, ModeEditing, TransportWindowProps } from "./useLegDraft";

export type LegsOf = { trip: Trip; legs: LegDraft[] };
type Edited = LegsOf & { typed: LegId[] };

export function useLegs({
  source,
  person,
  unsaved,
  keepMode,
  changed,
}: {
  source: LegsOf;
  person?: TravelerId;
  unsaved?: LegsOf;
  keepMode: TransportWindowProps["saveMode"];
  changed?: () => void;
}) {
  const [edited, setEdited] = useState<Edited | undefined>(
    () => unsaved && { ...unsaved, typed: unsaved.legs.map((l) => l.id) },
  );
  const latest = useRef(edited);
  const { trip, legs } = edited ?? source;
  const checks = inspectLegs(trip, legs, person);
  const now = (): Edited => latest.current ?? { ...source, typed: [] };
  function put(next?: Edited) {
    latest.current = next;
    setEdited(next);
  }
  const swap = (legs: LegDraft[], id: LegId, update: (leg: LegDraft) => LegDraft) =>
    legs.map((l) => (l.id === id ? withArrivalDay(l, update(l)) : l));
  function recognize(id: LegId, update: (leg: LegDraft) => LegDraft) {
    const current = now();
    const legs = swap(current.legs, id, update);
    if (legs.some((l, i) => l !== current.legs[i])) put({ ...current, legs });
  }
  function change(id: LegId, update: (leg: LegDraft) => LegDraft) {
    const { typed, ...current } = now();
    put({
      ...current,
      legs: swap(current.legs, id, update),
      typed: [...new Set([...typed, id])],
    });
    changed?.();
  }
  return {
    trip,
    legs,
    checks,
    typed: !!edited?.typed.length,
    now,
    change,
    set(legs: LegDraft[], trip: Trip) {
      put({ trip, legs, typed: legs.map((l) => l.id) });
      changed?.();
    },
    insert(after?: LegId) {
      const current = now();
      const at = current.legs.findIndex((l) => l.id === after);
      const added = after ? nextLeg(sure(current.legs[at])) : previousLeg(firstOf(current.legs));
      put({ ...current, legs: current.legs.toSpliced(at + 1, 0, added) });
      return added.id;
    },
    remove(id: LegId) {
      const { legs, typed, trip } = now();
      const others = typed.filter((other) => other !== id);
      put({ trip, legs: legs.filter((l) => l.id !== id), typed: others });
      changed?.();
    },
    settle() {
      if (!now().typed.length) put();
    },
    reset: () => put(),
    editing(id: LegId): LegEditing & ModeEditing {
      return {
        trip,
        leg: sure(legs.find((l) => l.id === id)),
        check: sure(checks.find((c) => c.plan.id === id)),
        change: (by) => change(id, by),
        recognize: (by) => recognize(id, by),
        async saveMode(mode: SavedMode, remove: boolean, instead: Mode) {
          const trip = await keepMode(mode, remove, now().trip);
          const { legs, typed } = now();
          put({
            trip,
            legs: legs.map((l) => (l.id === id || l.mode.id === mode.id ? { ...l, mode: instead } : l)),
            typed: [...new Set([...typed, id])],
          });
          changed?.();
        },
      };
    },
  };
}
export type Legs = ReturnType<typeof useLegs>;
