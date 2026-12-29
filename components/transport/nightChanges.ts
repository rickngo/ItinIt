import { coverage } from "@/lib/stays";
import { formatDate, type Transport, type Trip } from "@/lib/model";
import { type LegPlan, saveTransport } from "@/lib/planning";

export function nightChanges(trip: Trip, original: Transport | undefined, plans: LegPlan[]) {
  const nights: string[] = [];
  try {
    const next = saveTransport(
      trip,
      original,
      plans.map((plan) => ({ ...plan, route: { from: plan.route.from || "-", to: plan.route.to || "-" } })),
    );
    for (const person of trip.travelers.length ? trip.travelers : [undefined]) {
      const after = coverage(next, person?.id);
      for (const [i, night] of coverage(trip, person?.id).entries()) {
        const status = after[i]?.status;
        if (status && night.status !== status)
          nights.push(
            [person?.name, formatDate(night.day), night.status + " → " + status].filter(Boolean).join(" · "),
          );
      }
    }
  } catch {
    // Times that aren't complete yet change no nights.
  }
  return nights;
}
