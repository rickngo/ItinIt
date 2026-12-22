import { useEffect, useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { newRow, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers } from "@/lib/planning";
import type { Overlay } from "../planner/overlay";
import type { TripSaves } from "../planner/useTripSaves";

/** Links between accounts and travelers, and the question who you are in this trip. */
export function useTravelerChanges({
  trip,
  cloudEntry,
  historyKey,
  travelerId,
  overlay,
  open,
  saves: { persist, commitEdit },
  switchProfile,
  setResult,
}: {
  trip: Trip;
  cloudEntry: CloudTrip;
  historyKey: string;
  travelerId: string;
  overlay: Overlay | null;
  open: (overlay: Overlay | null) => void;
  saves: TripSaves;
  switchProfile: (id: string) => void;
  setResult: (text: string) => void;
}) {
  const [deferred, setDeferred] = useState<Set<string>>(() => new Set());
  const deferKey = "itinit.defer." + historyKey;
  useEffect(() => {
    if (!cloudEntry.access.prompt || overlay || deferred.has(deferKey)) return;
    try {
      if (sessionStorage.getItem(deferKey)) {
        setDeferred((keys) => new Set(keys).add(deferKey));
        return;
      }
    } catch {
      /* A failed preference can still be remembered in memory. */
    }
    open({ kind: "travelers", joining: true });
  }, [cloudEntry, overlay, deferred, deferKey, open]);
  async function changeTraveler(action: TravelerAction) {
    if (action.action === "dismiss") {
      try {
        await persist(trip, false, trip, { traveler: action });
        try {
          sessionStorage.removeItem(deferKey);
        } catch {
          /* Saved on the account. */
        }
      } catch {
        setDeferred((keys) => new Set(keys).add(deferKey));
        try {
          sessionStorage.setItem(deferKey, "1");
        } catch {
          /* Keep the agenda available. */
        }
      }
      open(null);
      return;
    }
    const saved =
      action.action === "create"
        ? await commitEdit(addTravelers(trip, [{ ...newRow(trip), name: action.name }]), trip, {
            traveler: action,
          })
        : await persist(trip, false, trip, { traveler: action });
    if (!saved) return;
    open(null);
    try {
      sessionStorage.removeItem(deferKey);
    } catch {
      /* The account holds the latest choice. */
    }
    if (action.action === "create" || action.action === "claim" || action.action === "switch") {
      const person =
        action.action === "create"
          ? saved.travelers.find((t) => !trip.travelers.some((p) => p.id === t.id))
          : saved.travelers.find((t) => t.id === action.id);
      if (person) {
        switchProfile(person.id);
        setResult("Account linked to " + person.name);
      }
      return;
    }
    const name = trip.travelers.find((t) => t.id === action.id)?.name;
    if (action.action === "delete" && action.id === travelerId) switchProfile("");
    if (action.action === "assign") {
      setResult("Account linked to " + name);
    } else setResult(name + (action.action === "unlink" ? " · Account unlinked" : " · Traveler deleted"));
  }

  return { changeTraveler, choiceDeferred: cloudEntry.access.prompt && deferred.has(deferKey) };
}
