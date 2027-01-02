import { conflictsOf, type Placed } from "../conflicts";
import type { TravelerId } from "../ids";
import type { TimeRange } from "../schema";
import { inHours, zoneOn } from "./clocks";
import { activityVisit } from "./kinds";
import type { AgendaView } from "./view";

export type Conflicts = (id: Placed["id"]) => { conflict: boolean; conflictIds: Placed["id"][] };

export function agendaConflicts(view: AgendaView): Conflicts {
  const { clocks, fixed, going, pathOf, rides, visits } = view;
  const { person } = view.viewer;
  const personal = [...clocks.personal].filter(([id]) => !person || id === person);
  const people = (plan: Parameters<typeof going>[0]) => new Set(person ? [person] : going(plan));
  const placed: Placed[] = [
    ...visits.map((visit) => {
      const own = new Map<TravelerId, TimeRange>();
      if (!fixed(visit) && activityVisit(visit))
        for (const [id, clock] of personal) {
          const time = inHours(visit.time, zoneOn(clock, visit.time));
          if (time !== visit.time) own.set(id, time);
        }
      const { id, time, parentId } = visit;
      return { id, time, parentId, individual: !!pathOf(visit), people: people(visit), timeFor: own };
    }),
    ...rides.map(({ leg, time }) => ({
      id: leg.id,
      time,
      individual: !!leg.travelerIds,
      people: people(leg),
      timeFor: new Map<TravelerId, TimeRange>(),
    })),
  ];
  const conflicts = conflictsOf(placed);
  return (id) => {
    const conflictIds = conflicts.get(id) ?? [];
    return { conflict: conflictIds.length > 0, conflictIds };
  };
}
