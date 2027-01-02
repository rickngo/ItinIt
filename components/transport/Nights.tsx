import type { Trip } from "@/lib/model";
import type { LegCheck } from "./inspectLegs";
import { nightChanges } from "./nightChanges";
import type { LegDraft } from "./transportDraft";
import { transportOf } from "./useLegDraft";

export function Nights({
  trip,
  legs,
  checks,
  changed,
}: {
  trip: Trip;
  legs: LegDraft[];
  checks: LegCheck[];
  changed: boolean;
}) {
  const plans = checks.map((c) => c.plan);
  const known = changed && checks.every((c) => !c.error || c.field === "from" || c.field === "to");
  return (
    <small className="booking-warning" role="status">
      {known &&
        nightChanges(trip, transportOf(trip, legs), plans).map((text) => <span key={text}>{text}</span>)}
    </small>
  );
}
