import { useState } from "react";
import type { HotelStay, ItemDraft, Trip } from "@/lib/model";
import type { VisitWindowName } from "../visits/VisitLines";

export type StayPlan = { stay: HotelStay; added: ItemDraft[] };

export type StayWindowName =
  | Extract<VisitWindowName, "address" | "website" | "type" | "booking" | "notes">
  | "dates"
  | "price"
  | "times"
  | "guests"
  | "hotels"
  | "night";

export type StayWindowProps = {
  trip: Trip;
  plan: StayPlan;
  unsaved?: boolean;
  save: (plan: StayPlan, base: Trip) => Promise<void> | void;
  close: () => void;
};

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
