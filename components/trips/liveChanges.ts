import type { Trip } from "@/lib/model";

function related(trip: Trip, id: string) {
  const transport = trip.transport.find((j) => j.id === id || j.legs.some((l) => l.id === id));
  const ids = new Set([id, ...(transport?.legs.map((l) => l.id) ?? [])]);
  const plans = [...trip.visits, ...trip.dayIdeas, ...trip.stays].filter((r) => ids.has(r.id));
  const text = JSON.stringify(plans);
  const modes = trip.modes.filter((m) => transport?.legs.some((l) => l.modeId === m.id));
  return {
    transport,
    modes,
    plans,
    activities: trip.activities.filter((a) => text.includes(JSON.stringify(a.id))),
  };
}

export const hasRecord = (trip: Trip, id: string) => {
  const { transport, plans } = related(trip, id);
  return !!transport || !!plans.length;
};

export const sameRecord = (before: Trip, after: Trip, id: string) =>
  JSON.stringify(related(before, id)) === JSON.stringify(related(after, id));
