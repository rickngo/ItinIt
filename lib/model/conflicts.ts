import type { LegId, TravelerId, VisitId } from "./ids";
import type { TimeRange } from "./schema";

type PlanId = VisitId | LegId;

export type Placed = {
  id: PlanId;
  time: TimeRange;
  parentId?: VisitId;
  /** Only for some travelers, so it can't stand in the way of plans of the others. */
  individual: boolean;
  people: ReadonlySet<TravelerId>;
  /** The time on the clock of each traveler for whom it differs. */
  timeFor: ReadonlyMap<TravelerId, TimeRange>;
};

type Span = { start: number; end: number };
type Sweeping = Placed & { span: Span; spanFor: Map<TravelerId, Span>; reach: Span; conflicts: Set<PlanId> };

const spanOf = ({ start, end }: TimeRange): Span => ({
  start: Date.parse(start.instant),
  end: Date.parse(end.instant),
});
const overlap = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

function sweeping(plan: Placed): Sweeping {
  const span = spanOf(plan.time);
  const spanFor = new Map([...plan.timeFor].map(([person, time]) => [person, spanOf(time)]));
  const all = [span, ...spanFor.values()];
  const reach = {
    start: Math.min(...all.map(({ start }) => start)),
    end: Math.max(...all.map(({ end }) => end)),
  };
  return { ...plan, span, spanFor, reach, conflicts: new Set() };
}

function inTheWay(a: Sweeping, b: Sweeping) {
  if (a.parentId === b.id || b.parentId === a.id) return false;
  const common = [...a.people].filter((person) => b.people.has(person));
  if (!common.length) return !(a.individual && b.individual) && overlap(a.span, b.span);
  return common.some((person) => overlap(a.spanFor.get(person) ?? a.span, b.spanFor.get(person) ?? b.span));
}

/** For each plan, the others at the same time. Only plans that are still going on are compared. */
export function conflictsOf(placed: Placed[]): Map<PlanId, PlanId[]> {
  const plans = placed.map(sweeping);
  let going: Sweeping[] = [];
  for (const plan of plans.toSorted((a, b) => a.reach.start - b.reach.start)) {
    going = going.filter(({ reach }) => reach.end > plan.reach.start);
    for (const other of going)
      if (inTheWay(plan, other)) {
        plan.conflicts.add(other.id);
        other.conflicts.add(plan.id);
      }
    going.push(plan);
  }
  const ids = plans.map(({ id }) => id);
  return new Map(
    plans.map(({ id, conflicts }) => [id, conflicts.size ? ids.filter((other) => conflicts.has(other)) : []]),
  );
}
