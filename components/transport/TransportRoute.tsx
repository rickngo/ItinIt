import type { LegEditing } from "./useLegDraft";
import { ArrivalDay, DepartureDay, LegClocks, RouteFields } from "./LegFields";
import { needsArrivalDay } from "./arrivalDay";

export function TransportRoute({ draft }: { draft: LegEditing }) {
  return (
    <>
      <div className="fields">
        <RouteFields draft={draft} />
      </div>
      <div className="fields leg-days">
        <DepartureDay draft={draft} />
        {needsArrivalDay(draft.leg) && <ArrivalDay draft={draft} />}
      </div>
      <LegClocks draft={draft} />
    </>
  );
}
