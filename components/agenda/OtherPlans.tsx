"use client";

import { useMemo } from "react";
import { isTimed } from "@/lib/model";
import { RegionCard } from "./RegionCard";
import { CloseSplit, planNames } from "./SplitParts";
import { VisitCard } from "./VisitCard";
import { during, isOuting, isVisit, type SplitSpan, transportSpans } from "./agendaLayout";
import { readOnlyPlan } from "./readOnlyPlan";
import type { AgendaState } from "./useAgenda";
import { pathItems } from "./useSeparatePlans";

/** What the others do meanwhile, at the same hours. */
export function OtherPlans({
  agenda,
  span,
  onClose,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  onClose: () => void;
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
          <span className="ag-split-names" data-name>
            {planNames(agenda, path)}
          </span>
          <div className="ag-split-plan">
            {/* The same hours as the calendar behind it. */}
            <div style={{ top: -(span.start / 60 - from) * hourHeight - 2 }}>
              {rows.map((row) => {
                const key = row.item.id + (row.legSegment ?? "");
                if (isOuting(row))
                  return (
                    <RegionCard key={key} agenda={reading} span={row} layout={regions.get(row.item.id)!} />
                  );
                return (
                  isVisit(row) && <VisitCard key={key} agenda={reading} span={row} baseline={from * 60} />
                );
              })}
            </div>
          </div>
        </section>
      ))}
      <CloseSplit onClose={onClose} />
    </div>
  );
}
