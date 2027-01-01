import { useState } from "react";
import type { Stay, ActivityDraft, Trip } from "@/lib/model";
import type { VisitWindowName } from "../visits/VisitLines";

export type StayPlan = { stay: Stay; added: ActivityDraft[] };

export type StayWindowName =
  | Extract<VisitWindowName, "address" | "website" | "type" | "booking" | "notes">
  | "dates"
  | "price"
  | "cancellation"
  | "times"
  | "guests"
  | "places to stay"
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
    change: (update: (stay: Stay) => Stay) => {
      setDirty(true);
      setStay(update);
    },
    keep: (next = stay) => props.save({ ...plan, stay: next }, trip),
  };
}
