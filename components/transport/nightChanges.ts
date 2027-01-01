import { changedNights } from "@/lib/stays";
import { formatDate, type Transport, type Trip } from "@/lib/model";
import { type LegPlan, saveTransport } from "@/lib/planning";

export function nightChanges(trip: Trip, original: Transport | undefined, plans: LegPlan[]) {
  try {
    const next = saveTransport(
      trip,
      original,
      plans.map((plan) => ({ ...plan, route: { from: plan.route.from || "-", to: plan.route.to || "-" } })),
    );
    return changedNights(trip, next).map(({ person, day, from, to }) =>
      [person?.name, formatDate(day), from + " → " + to].filter(Boolean).join(" · "),
    );
  } catch {
    return [];
  }
}
