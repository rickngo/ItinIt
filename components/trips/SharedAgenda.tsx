"use client";

import { useState } from "react";
import type { SharedPlan, TravelClock, Trip } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { useAgendaSettings } from "../agenda/controls/AgendaSettings";
import { designColors } from "../ui/marks/CategoryColors";
import { usePhone } from "../ui/hooks/useMedia";
import { ReadOnlyTrip } from "./ReadOnlyTrip";

// Choices apply only to their own period. The server sends anonymous schedules,
// never profiles. Shared visits fall through to every view.
export default function SharedAgenda({
  trip,
  plans,
  clock,
}: {
  trip: Trip;
  plans: SharedPlan[];
  clock: TravelClock;
}) {
  const [selection, select] = useState<Record<string, number>>({});
  const hidden = new Set<string>();
  const splits = plans.map(({ time, groups }, i) => {
    const id = "period-" + i;
    const visible = new Set(groups[selection[id] ?? 0]);
    for (const group of groups) for (const visit of group) if (!visible.has(visit)) hidden.add(visit);
    return {
      id,
      time,
      tripId: trip.id,
      revision: 1,
      title: "Separate plans",
      paths: groups.map((_, j) => ({
        id: id + "-" + j,
        name: "Group " + (j < 26 ? String.fromCharCode(65 + j) : j + 1),
        travelerIds: [],
        visitIds: [],
      })),
    };
  });
  const shown = { ...trip, splits, visits: trip.visits.filter((v) => !hidden.has(v.id)) };
  const settings = useAgendaSettings(trip, "share", { ownClock: clock, phone: usePhone() });
  return (
    <ReadOnlyTrip
      trip={trip}
      aside={
        <>
          View only{" "}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Loads the planner with its own styles, in their own order. */}
          <a className="wordmark" href="/">
            ItinIt
          </a>
        </>
      }
    >
      <Agenda
        readOnly
        workspaceAgenda
        trip={shown}
        ownClock={clock}
        settings={settings}
        now={settings.now}
        focusDay={settings.now?.day ?? trip.startDate}
        colors={designColors.daybreak}
        cards={settings.cards}
        publicGroups={selection}
        onPublicGroup={(id, group) => select({ ...selection, [id]: group })}
      />
    </ReadOnlyTrip>
  );
}
