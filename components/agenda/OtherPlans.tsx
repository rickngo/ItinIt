"use client";

import { type ReactNode, useMemo } from "react";
import { isTimed } from "@/lib/model";
import { ParentCard } from "./ParentCard";
import { planNames, SplitPeople } from "./SplitParts";
import { VisitCard } from "./VisitCard";
import { during, isParent, isVisit, type SplitSpan, transportSpans } from "./agendaLayout";
import { readOnlyPlan } from "./readOnlyPlan";
import type { AgendaState } from "./useAgenda";
import { pathItems } from "./useSeparatePlans";

/** What the others do meanwhile, at the same hours. */
export function OtherPlans({
  agenda,
  span,
  top,
  room,
  children,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  /** Where the card starts, in minutes. */
  top: number;
  /** How many initials fit at the edge of a plan. */
  room: number;
  children: ReactNode;
}) {
  const { from, hourHeight, layoutDay, ownClock, settings, shownPath, trip } = agenda;
  const { split, day } = span;
  const current = shownPath(split);
  const plans = useMemo(
    () =>
      split.paths
        .filter((path) => path !== current)
        .map((path) => {
          const spans = pathItems(trip, split, path, settings.follows, ownClock)
            .filter(isTimed)
            .flatMap(transportSpans);
          const { visible, regions } = layoutDay(day, spans, []);
          return { path, regions, rows: visible.filter((row) => during(row, span)) };
        }),
    [split, current, trip, settings.follows, ownClock, layoutDay, day, span],
  );
  const reading = readOnlyPlan(agenda);
  return (
    <div className="ag-split-others">
      {plans.map(({ path, regions, rows }) => (
        <section key={path.id} aria-label={planNames(agenda, path)}>
          <div className="ag-split-edge" data-hint={planNames(agenda, path)}>
            <SplitPeople agenda={agenda} path={path} room={room} />
          </div>
          <div className="ag-split-plan">
            {/* The same hours as the calendar behind it. */}
            <div style={{ top: -(top / 60 - from) * hourHeight - 2 }}>
              {rows.map((row) => {
                const key = row.item.id + (row.legSegment ?? "");
                if (isParent(row))
                  return (
                    <ParentCard key={key} agenda={reading} span={row} layout={regions.get(row.item.id)!} />
                  );
                return (
                  isVisit(row) && <VisitCard key={key} agenda={reading} span={row} baseline={from * 60} />
                );
              })}
            </div>
          </div>
        </section>
      ))}
      {children}
    </div>
  );
}
