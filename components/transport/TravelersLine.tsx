import { Users } from "lucide-react";
import { samePeople, travelerNames, type Trip } from "@/lib/model";
import { firstOf } from "@/lib/sure";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { DetailLine } from "../ui/windows/DetailLine";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import type { LegCheck } from "./inspectLegs";
import { TravelersWindow } from "./TransportWindows";
import type { TransportWindowName, TransportWindowProps } from "./useLegDraft";

export function TravelersLine({
  trip,
  window,
  disabled,
  form,
  checks,
}: {
  trip: Trip;
  window: OpenWindow<TransportWindowName>;
  disabled: boolean;
  form: TransportWindowProps;
  checks: LegCheck[];
}) {
  const names = useItineraryNames();
  if (trip.travelers.length < 2) return null;
  const everyone = trip.travelers.map((person) => person.id);
  const ids = firstOf(checks).plan.travelerIds;
  const varies = checks.some(({ plan }) => !samePeople(plan.travelerIds ?? everyone, ids ?? everyone));
  return (
    <DetailLine
      label="Traveling"
      icon={<Users size={16} />}
      title={
        varies ? "Varies by leg" : ids ? travelerNames(trip, ids, undefined, names) || "No one" : "Everyone"
      }
      text="Traveling"
      expanded={window.name === "travelers"}
      disabled={disabled}
      onOpen={() => window.open("travelers")}
    >
      {window.name === "travelers" && <TravelersWindow {...form} />}
    </DetailLine>
  );
}
