import { useState } from "react";
import type { HotelStay, ItemDraft, Trip } from "@/lib/model";
import type { VisitWindowName } from "../visits/VisitLines";

/** A stay, with the hotels it names that aren't saved yet. */
export type StayPlan = { stay: HotelStay; added: ItemDraft[] };

export type StayWindowName =
  | Extract<VisitWindowName, "address" | "website" | "kind" | "booking" | "notes">
  | "dates"
  | "price"
  | "times"
  | "guests"
  | "hotels"
  | "night";

export type StayWindowProps = {
  trip: Trip;
  plan: StayPlan;
  /** Holds values that were never saved, from a save that failed. */
  unsaved?: boolean;
  save: (plan: StayPlan, base: Trip) => Promise<void> | void;
  close: () => void;
};

/** What one window changes about a stay. Whatever arrives meanwhile, it keeps the plan it opened on. */
export function useStayDraft(props: StayWindowProps) {
  const [{ trip, plan }] = useState(props);
  const [stay, setStay] = useState(plan.stay);
  const [dirty, setDirty] = useState(!!props.unsaved);
  return {
    trip,
    original: plan.stay,
    stay,
    dirty,
    change: (update: (stay: HotelStay) => HotelStay) => {
      setDirty(true);
      setStay(update);
    },
    keep: (next = stay) => props.save({ ...plan, stay: next }, trip),
  };
}
