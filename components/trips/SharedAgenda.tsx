"use client";

import { type ReactNode, useMemo, useState } from "react";
import { asId, decodeSharedTrip } from "@/lib/model";
import Agenda from "../agenda/Agenda";
import { useAgendaSettings } from "../agenda/controls/AgendaSettings";
import { designColors } from "../ui/marks/CategoryColors";
import { usePhone } from "../ui/hooks/useMedia";
import { ReadOnlyTrip } from "./ReadOnlyTrip";

export default function SharedAgenda({ itinerary, notice }: { itinerary: unknown; notice?: ReactNode }) {
  const { trip, plans, clock } = useMemo(() => decodeSharedTrip(itinerary), [itinerary]);
  const [selection, select] = useState<Record<string, number>>({});
  const hidden = new Set<string>();
  const separatePlans = plans.map(({ time, groups }, i) => {
    const id = asId("period-" + i);
    const visible = new Set(groups[selection[id] ?? 0]);
    for (const group of groups) for (const plan of group) if (!visible.has(plan)) hidden.add(plan);
    return {
      id,
      time,
      tripId: trip.id,
      revision: 1,
      title: "Separate plans",
      paths: groups.map((_, j) => ({
        id: asId(id + "-" + j),
        name: "Group " + (j < 26 ? String.fromCharCode(65 + j) : j + 1),
        travelerIds: [],
      })),
    };
  });
  const isShown = ({ id }: { id: string }) => !hidden.has(id);
  const transport = trip.transport.map((row) => ({ ...row, legs: row.legs.filter(isShown) }));
  const shown = { ...trip, separatePlans, visits: trip.visits.filter(isShown), transport };
  const settings = useAgendaSettings(trip, "share", { ownClock: clock, phone: usePhone() });
  return (
    <ReadOnlyTrip
      trip={trip}
      aside={
        <>
          View only{" "}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- The planner keeps its own addresses, which Next.js would not follow. */}
          <a className="wordmark" href="/">
            ItinIt
          </a>
        </>
      }
      notice={notice}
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
