import { useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { useScoped } from "../../ui/hooks/useScoped";
import { useStored } from "../../ui/hooks/useStored";
import { chooseCompany, type Overlay } from "./overlay";

const joining: Overlay = { kind: "travelers", first: "join" };

export function useOverlay({ access, automatic, trip }: CloudTrip, historyKey: string) {
  const [chosen, open] = useState<Overlay | null>(null);
  const deferral = useStored("itinit.defer." + historyKey, "session");
  const [apartOnArrival] = useScoped(historyKey, trip.separatePlans.length > 0);
  const question = () => {
    if (deferral.value !== null) return null;
    if (access.prompt) return joining;
    return automatic && apartOnArrival ? chooseCompany : null;
  };
  return { overlay: chosen ?? question(), open, deferral };
}
