"use client";

import { useMemo } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { travelerPlans } from "@/lib/planning";
import { useItineraryNames } from "../travelers/ItineraryNames";

export function JoinedTrip({
  cloudTrip,
  busy,
  help,
  dismiss,
}: {
  cloudTrip: CloudTrip;
  busy: boolean;
  help: () => void;
  dismiss: () => void;
}) {
  const labels = useItineraryNames();
  const person = cloudTrip.trip.travelers.find((t) => t.id === cloudTrip.access.selfId);
  const booked = useMemo(
    () => person && travelerPlans(cloudTrip.trip, person.id).some((p) => p.bookings.length),
    [cloudTrip.trip, person],
  );
  if (!person) return null;
  return (
    <div className="joined-trip">
      <div role="status">
        You joined as <strong>{labels.get(person.id) ?? person.name}</strong>.
        {booked && " Check group sizes for confirmed bookings."}
      </div>
      <button className="activity-link" disabled={busy} onClick={help}>
        I’m just helping plan
      </button>
      <button className="outline-new" disabled={busy} onClick={dismiss}>
        Got it
      </button>
    </div>
  );
}
