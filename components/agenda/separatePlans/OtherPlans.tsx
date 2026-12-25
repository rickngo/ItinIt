"use client";

import { type ReactNode, useMemo } from "react";
import { isTimed } from "@/lib/model";
import { ParentCard } from "../cards/ParentCard";
import { planNames, SplitPeople } from "./SplitParts";
import { VisitCard } from "../cards/VisitCard";
import { during, isParent, isVisit, type SplitSpan, transportSpans } from "../agendaLayout";
import { readOnlyPlan } from "../readOnlyPlan";
import type { AgendaState } from "../useAgenda";
import { pathItems } from "./useSeparatePlans";

export function OtherPlans({
  agenda,
  span,
  topMinute,
  initialsThatFit,
  children,
}: {
  agenda: AgendaState;
  span: SplitSpan;
  topMinute: number;
  initialsThatFit: number;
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
            <SplitPeople agenda={agenda} path={path} initialsThatFit={initialsThatFit} />
          </div>
          <div className="ag-split-plan">
            {!rows.length && <p className="shelf-caption">Nothing planned</p>}
            <div style={{ top: -(topMinute / 60 - from) * hourHeight - 2 }}>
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
