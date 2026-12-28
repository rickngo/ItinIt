import { ArrivalDay, DepartureDay, LegClocks, needsArrivalDay, RouteFields } from "../transport/LegFields";
import type { LegEditing } from "../transport/useLegDraft";

export function TransportRoute({ draft }: { draft: LegEditing }) {
  return (
    <>
      <div className="fields">
        <RouteFields draft={draft} />
      </div>
      <div className="fields add-when">
        <DepartureDay draft={draft} />
        <LegClocks draft={draft} />
        {needsArrivalDay(draft.leg) && <ArrivalDay draft={draft} />}
      </div>
    </>
  );
}
