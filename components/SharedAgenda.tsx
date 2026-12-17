"use client";

import { useState } from "react";
import type { SharedPlan, Trip } from "@/lib/model";
import Agenda from "./Agenda";

// Choices apply only to their own period. The server sends anonymous schedules,
// never profiles. Shared visits fall through to every view.
export default function SharedAgenda({ trip, plans }: { trip: Trip; plans: SharedPlan[] }) {
  const [selection, select] = useState<Record<string, number>>({});
  const hidden = new Set<string>();
  const splits = plans.map(({ time, groups }, i) => {
    const id = "period-" + i;
    const visible = new Set(groups[selection[id] ?? 0]);
    for (const group of groups)
      for (const visit of group) if (!visible.has(visit)) hidden.add(visit);
    return {
      id, time, tripId: trip.id, revision: 1, title: "Separate plans",
      paths: groups.map((_, j) => ({
        id: id + "-" + j, name: "Group " + (j < 26 ? String.fromCharCode(65 + j) : j + 1),
        travelerIds: [], visitIds: [],
      })),
    };
  });
  return <Agenda readOnly trip={{ ...trip, splits, visits: trip.visits.filter(v => !hidden.has(v.id)) }}
    publicGroups={selection} onPublicGroup={(id, group) => select({ ...selection, [id]: group })} />;
}
