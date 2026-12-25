import { useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { useStored } from "../../ui/hooks/useStored";
import type { Overlay } from "./overlay";

const joining: Overlay = { kind: "travelers", joining: true };

/** The open dialog. Until somebody new says who they are, or puts it off, that question is open. */
export function useOverlay({ access }: CloudTrip, historyKey: string) {
  const [chosen, open] = useState<Overlay | null>(null);
  const deferral = useStored("itinit.defer." + historyKey, "session");
  const asked = access.prompt && deferral.value === null ? joining : null;
  return { overlay: chosen ?? asked, open, deferral };
}
