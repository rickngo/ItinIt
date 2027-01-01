import { type TravelerId, newRow, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers } from "@/lib/planning";
import { chooseCompany, type Overlay } from "../planner/dialogs/overlay";
import type { TripSaves } from "../planner/saving/useTripSaves";
import type { useStored } from "../ui/hooks/useStored";

export function useTravelerChanges({
  trip,
  automatic,
  travelerId,
  deferral,
  open,
  saves: { persist, commitEdit },
  switchProfile,
  setResult,
}: {
  trip: Trip;
  automatic: boolean;
  travelerId: TravelerId;
  deferral: ReturnType<typeof useStored>;
  open: (overlay: Overlay | null) => void;
  saves: TripSaves;
  switchProfile: (id?: TravelerId) => void;
  setResult: (text: string) => void;
}) {
  async function changeTraveler(action: TravelerAction) {
    if (action.action === "dismiss") {
      try {
        await persist(trip, trip, { traveler: action });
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
        : await persist(trip, trip, { traveler: action });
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
        if (action.action === "create" && saved.separatePlans.length) open(chooseCompany);
        else setResult("Account linked to " + person.name);
      }
      return;
    }
    const name = trip.travelers.find((t) => t.id === action.id)?.name;
    if (action.action === "delete" && action.id === travelerId) switchProfile();
    if (action.action === "assign") {
      setResult("Account linked to " + name);
    } else setResult(name + (action.action === "unlink" ? " · Account unlinked" : " · Traveler deleted"));
  }

  async function goWith(next: Trip) {
    open(chooseCompany);
    if (automatic) await persist(trip, trip, { traveler: { action: "dismiss" } });
    if (next !== trip) {
      if (!(await commitEdit(next, trip))) return;
      setResult("Separate plans updated");
    }
    open(null);
  }

  return { changeTraveler, goWith };
}
