import { newRow, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers } from "@/lib/planning";
import type { TripSaves } from "../planner/saving/useTripSaves";
import type { useStored } from "../ui/hooks/useStored";

export function useTravelerChanges({
  trip,
  travelerId,
  deferral,
  open,
  saves: { persist, commitEdit },
  switchProfile,
  setResult,
}: {
  trip: Trip;
  travelerId: string;
  deferral: ReturnType<typeof useStored>;
  open: (overlay: null) => void;
  saves: TripSaves;
  switchProfile: (id: string) => void;
  setResult: (text: string) => void;
}) {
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

  return { changeTraveler };
}
