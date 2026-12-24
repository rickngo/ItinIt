import { coverage, stayWord } from "@/lib/accommodation";
import { formatDate, type Journey, type Trip } from "@/lib/model";
import { type LegPlan, saveJourney } from "@/lib/planning";

/** How each traveler's nights change with these plans, such as a night that is spent on a train. */
export function nightChanges(trip: Trip, original: Journey | undefined, plans: LegPlan[]) {
  const nights: string[] = [];
  try {
    const next = saveJourney(
      trip,
      original,
      // The places can still be missing, and say nothing about the nights.
      plans.map((plan) => ({ ...plan, route: { from: plan.route.from || "-", to: plan.route.to || "-" } })),
    );
    for (const person of trip.travelers.length ? trip.travelers : [undefined]) {
      const after = coverage(next, person?.id);
      for (const [i, night] of coverage(trip, person?.id).entries()) {
        const status = after[i]?.status;
        if (status && night.status !== status)
          nights.push(
            [person?.name, formatDate(night.day), stayWord(night.status) + " → " + stayWord(status)]
              .filter(Boolean)
              .join(" · "),
          );
      }
    }
  } catch {
    // The window says what is wrong when it is done.
  }
  return nights;
}
