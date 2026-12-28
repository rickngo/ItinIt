import type { Trip } from "@/lib/model";

function related(trip: Trip, id: string) {
  const journey = trip.journeys.find((j) => j.id === id || j.legs.some((l) => l.id === id));
  const ids = new Set([id, ...(journey?.legs.map((l) => l.id) ?? [])]);
  const plans = [...trip.visits, ...trip.dayIdeas, ...trip.stays].filter((r) => ids.has(r.id));
  const text = JSON.stringify(plans);
  const modes = trip.modes.filter((m) => journey?.legs.some((l) => l.modeId === m.id));
  return {
    journey,
    modes,
    plans,
    activities: trip.activities.filter((a) => text.includes(JSON.stringify(a.id))),
  };
}

export const hasRecord = (trip: Trip, id: string) => {
  const { journey, plans } = related(trip, id);
  return !!journey || !!plans.length;
};

export const sameRecord = (before: Trip, after: Trip, id: string) =>
  JSON.stringify(related(before, id)) === JSON.stringify(related(after, id));
