import { useEffect } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { newRow, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers } from "@/lib/planning";
import type { Overlay } from "../planner/overlay";
import type { TripSaves } from "../planner/useTripSaves";
import { useStored } from "../ui/useStored";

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
  const deferral = useStored("itinit.defer." + historyKey, "session");
  const deferred = deferral.value !== null;
  useEffect(() => {
    if (!cloudEntry.access.prompt || overlay || deferred) return;
    open({ kind: "travelers", joining: true });
  }, [cloudEntry, overlay, deferred, open]);
  async function changeTraveler(action: TravelerAction) {
    if (action.action === "dismiss") {
      try {
        await persist(trip, false, trip, { traveler: action });
        deferral.save(null);
      } catch {
        deferral.save("1");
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
    deferral.save(null);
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

  return { changeTraveler, choiceDeferred: cloudEntry.access.prompt && deferred };
}
